// VOD only. No keys, custom authorization headers, track muxing or transcoding.
const DPMedia = (() => {
  class MediaError extends Error {}
  function address(value, base) {
    let url;
    try { url = new URL(value, base); } catch {}
    if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) {
      throw new MediaError("不支持该资源地址");
    }
    return url.href;
  }

  async function read(url, signal, limit, label) {
    const timeout = AbortSignal.timeout(20000);
    try {
      const r = await fetch(address(url), {
        signal: AbortSignal.any([signal, timeout]), credentials: "omit"
      });
      if ([401, 403, 410].includes(r.status)) throw new MediaError("无访问权限或链接已过期");
      if (!r.ok || r.status === 206 || !r.body) throw new MediaError(label + "读取失败 (" + r.status + ")");
      const reader = r.body.getReader();
      const parts = [];
      let size = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
          await reader.cancel();
          throw new MediaError("超过本地合并容量限制");
        }
        parts.push(value);
      }
      if (!size) throw new MediaError(label + "为空");
      return { base: r.url || url, blob: new Blob(parts) };
    } catch (err) {
      if (signal.aborted) throw new MediaError("已取消下载");
      if (err instanceof MediaError) throw err;
      throw new MediaError(label + (timeout.aborted ? "超时" : "网络异常"));
    }
  }

  async function playlist(url, signal) {
    const {base, blob} = await read(url, signal, 2 * 1024 ** 2, "播放列表");
    const lines = (await blob.text()).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.shift() !== "#EXTM3U") throw new MediaError("无效的 HLS 播放列表");
    const variants = [], segments = [];
    let init = "", info = null, duration = false;
    for (const line of lines) {
      if (/^#EXT-X-(?:SESSION-)?KEY\b/i.test(line) && !/^#EXT-X-KEY:METHOD=NONE$/i.test(line)) {
        throw new MediaError("不支持加密或 DRM 视频");
      }
      if (/^#EXT-X-(?:BYTERANGE|DISCONTINUITY|GAP|I-FRAMES-ONLY|PART|SKIP|DEFINE|SESSION-KEY)\b/i.test(line) ||
          /^#EXT-X-MEDIA:.*TYPE=(?:AUDIO|VIDEO).*\bURI=/i.test(line)) {
        throw new MediaError("暂不支持分离音视频、分段范围或不连续流");
      }
      if (line.startsWith("#EXT-X-STREAM-INF:")) {
        if (info || /(?:[:,])(?:AUDIO|VIDEO)=/.test(line)) throw new MediaError("暂不支持分离音视频");
        const resolution = line.match(/\bRESOLUTION=(\d+)x(\d+)/);
        const bitrate = Number(line.match(/[:,]BANDWIDTH=(\d+)/)?.[1]) || 0;
        const label = [resolution && resolution[2]+"p", bitrate && Math.round(bitrate/1000)+" kb/s"].filter(Boolean).join(" · ");
        info = {bitrate, label: label || "画质 " + (variants.length + 1)};
      } else if (line.startsWith("#EXT-X-MAP:")) {
        const uri = line.match(/[:,]URI="([^"]+)"/)?.[1];
        if (!uri || init || segments.length || line.includes("BYTERANGE")) throw new MediaError("不支持该初始化分片");
        init = address(uri, base);
      } else if (line.startsWith("#EXTINF:")) {
        if (duration) throw new MediaError("缺少视频分片");
        duration = true;
      } else if (!line.startsWith("#")) {
        if (info) variants.push({...info,url: address(line, base)});
        else if (duration) segments.push(address(line, base));
        else throw new MediaError("无法识别的分片");
        info = null;
        duration = false;
      }
    }
    if (info || duration || (variants.length && segments.length)) throw new MediaError("播放列表不完整");
    if (variants.length) return {variants: variants.sort((a,b)=>b.bitrate-a.bitrate)};
    if (!lines.includes("#EXT-X-ENDLIST")) throw new MediaError("暂不支持直播或未结束的流");
    if (!segments.length || segments.length > 600) throw new MediaError("分片为空或超过 600 个");
    return {init, segments};
  }

  async function assemble(list, signal, progress) {
    if (!list.segments) throw new MediaError("不支持多层主播放列表");
    const urls = list.init ? [list.init,...list.segments] : list.segments;
    const parts = [];
    let remaining = 256 * 1024 ** 2;
    for (const [i,url] of urls.entries()) {
      const {blob} = await read(url, signal, remaining, "分片 #" + (i+1));
      remaining -= blob.size;
      const header = new Uint8Array(await blob.slice(0, 512).arrayBuffer());
      if (list.init) {
        const prefix = new TextDecoder("latin1").decode(header);
        if (i === 0) {
          const init = new TextDecoder("latin1").decode(await blob.arrayBuffer());
          if (!init.includes("ftyp") || !init.includes("moov") || !init.includes("vide")) throw new MediaError("无效的视频初始化分片");
          if (/pssh|encv|enca|tenc/.test(init)) throw new MediaError("不支持加密视频");
        } else if (!/moof|styp|sidx/.test(prefix)) throw new MediaError("无效的 fMP4 分片");
      } else if (blob.size % 188 || header[0] !== 0x47 || header[188] !== 0x47) {
        throw new MediaError("仅支持 MPEG-TS 或带初始化分片的 fMP4");
      }
      parts.push(blob);
      progress(i+1, urls.length);
    }
    return {blob:new Blob(parts,{type:list.init ? "video/mp4" : "video/mp2t"}),ext:list.init ? "mp4" : "ts"};
  }

  async function monitor(id, signal, progress) {
    while (true) {
      if (signal.aborted) {
        await chrome.downloads.cancel(id).catch(()=>{});
        throw new MediaError("已取消下载");
      }
      const [item] = await chrome.downloads.search({id});
      if (!item) throw new MediaError("下载记录不可用，请检查浏览器下载列表");
      if (item.state === "interrupted") {
        if (item.error === "USER_CANCELED") throw new MediaError("已取消下载");
        if (/SERVER_(FORBIDDEN|UNAUTHORIZED)/.test(item.error)) throw new MediaError("无访问权限或链接已过期");
        throw new MediaError("下载中断，请检查网络和可用空间");
      }
      if (item.state === "complete") {
        if (!item.bytesReceived || /text\/html|application\/json/.test(item.mime)) throw new MediaError("文件为空或不是视频，请检查下载列表");
        return;
      }
      progress(item.bytesReceived, item.totalBytes);
      await new Promise(resolve => setTimeout(resolve, 450));
    }
  }
  return {playlist, assemble, monitor, MediaError};
})();
