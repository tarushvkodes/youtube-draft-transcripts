// fetch-transcripts.js — download YouTube's auto-generated transcripts for a list of your videos,
// including private and draft uploads that yt-dlp cannot read.
// Run in the DevTools console on https://www.youtube.com while signed in to the channel's account.
// Input: window.YTDT_VIDEOS = [{ id, title? }, ...]  (the output of list-videos.js) or an array of video ID strings.
// Options: window.YTDT_CONFIG = { concurrency: 6, download: true }
(async () => {
  const opt = Object.assign({ concurrency: 6, download: true }, window.YTDT_CONFIG || {});
  if (location.hostname !== 'www.youtube.com') throw new Error('Run this on https://www.youtube.com');
  const input = (window.YTDT_VIDEOS || []).map((v) => (typeof v === 'string' ? { id: v } : v));
  if (!input.length) throw new Error('Set window.YTDT_VIDEOS first (see README).');
  const cfg = ytcfg.data_;

  const sha1 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const cookie = (n) => (document.cookie.split('; ').find((c) => c.startsWith(n + '=')) || '').slice(n.length + 1);

  async function getPanel(body) {
    const ts = Math.floor(Date.now() / 1000), o = location.origin;
    const auth = [
      'SAPISIDHASH ' + ts + '_' + (await sha1(ts + ' ' + cookie('SAPISID') + ' ' + o)),
      'SAPISID1PHASH ' + ts + '_' + (await sha1(ts + ' ' + cookie('__Secure-1PAPISID') + ' ' + o)),
      'SAPISID3PHASH ' + ts + '_' + (await sha1(ts + ' ' + cookie('__Secure-3PAPISID') + ' ' + o)),
    ].join(' ');
    const res = await fetch('/youtubei/v1/get_panel?prettyPrint=false', {
      method: 'POST', credentials: 'include',
      headers: {
        'Content-Type': 'application/json', Authorization: auth, 'X-Origin': o, 'X-Goog-AuthUser': String(cfg.SESSION_INDEX || 0),
        'X-Youtube-Client-Name': String(cfg.INNERTUBE_CONTEXT_CLIENT_NAME), 'X-Youtube-Client-Version': cfg.INNERTUBE_CLIENT_VERSION,
      },
      body: JSON.stringify({ context: cfg.INNERTUBE_CONTEXT, ...body }),
    });
    return { status: res.status, json: res.ok ? await res.json() : null };
  }

  // The transcript panel's params are a tiny protobuf: field 165 { field 1: videoId, field 3: 2 }.
  const panelParams = (id) => btoa('\xaa\x09\x0f\x0a\x0b' + id + '\x18\x02');

  function segments(json) {
    const out = [];
    (function walk(o) {
      if (!o || typeof o !== 'object') return;
      const item = o.macroMarkersPanelItemViewModel && o.macroMarkersPanelItemViewModel.item;
      if (item && item.timelineItemViewModel) {
        const cmd = o.macroMarkersPanelItemViewModel.onTap && o.macroMarkersPanelItemViewModel.onTap.innertubeCommand;
        const t = cmd && cmd.watchEndpoint ? cmd.watchEndpoint.startTimeSeconds || 0 : null;
        const text = (item.timelineItemViewModel.contentItems || [])
          .map((c) => c.transcriptSegmentViewModel && c.transcriptSegmentViewModel.simpleText).filter(Boolean).join(' ');
        out.push({ t, text });
        return;
      }
      for (const k in o) walk(o[k]);
    })(json);
    return out;
  }

  const results = {};
  let next = 0, ok = 0, none = 0, failed = 0;
  async function worker() {
    while (next < input.length) {
      const v = input[next++];
      let r;
      for (let attempt = 0; attempt < 5; attempt++) {
        try { r = await getPanel({ panelId: 'PAmodern_transcript_view', params: panelParams(v.id) }); } catch (e) { r = { status: 0 }; }
        if (r.status === 200) break;
        await new Promise((z) => setTimeout(z, 1500 * (attempt + 1) ** 2));
      }
      if (!r || r.status !== 200) { failed++; results[v.id] = { ...v, status: 'failed' }; continue; }
      const segs = segments(r.json);
      if (segs.length) { ok++; results[v.id] = { ...v, status: 'ok', segments: segs }; }
      else { none++; results[v.id] = { ...v, status: 'none' }; }
      if ((ok + none + failed) % 25 === 0) console.log('[ytdt]', ok + none + failed, '/', input.length);
    }
  }
  await Promise.all(Array.from({ length: opt.concurrency }, worker));

  window.YTDT_RESULT = results;
  if (opt.download) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(results)], { type: 'application/json' }));
    a.download = 'transcripts.json'; a.click();
  }
  const summary = { videos: input.length, withTranscript: ok, noTranscript: none, failed };
  console.log('[ytdt] done', summary);
  return summary;
})();
