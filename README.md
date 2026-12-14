# youtube-draft-transcripts

Download YouTube's auto-generated transcripts for **your own** videos, including **private and draft** uploads.

`yt-dlp` and the public caption endpoints can't read draft or private videos. YouTube Studio still shows their transcripts to the owner, though. These two scripts run in your signed-in browser, use the same internal endpoints the YouTube website uses, and save everything to JSON.

No install, no API key, no OAuth app. Nothing leaves your browser except requests to YouTube.

## How it works

1. **List your videos** (`list-videos.js`, run on studio.youtube.com). It pages through `youtubei/v1/creator/list_creator_videos`, the call behind Studio's *Content* tab, and keeps videos newer than `sinceDays` and longer than `minSeconds`.
2. **Fetch transcripts** (`fetch-transcripts.js`, run on www.youtube.com). For each video it calls `youtubei/v1/get_panel` with the transcript panel (`PAmodern_transcript_view`). That is the call behind *Show transcript* on a watch page. One request returns the whole transcript with timestamps.

Both scripts sign requests with your session cookie (the standard `SAPISIDHASH` header). That is why they must run in a tab where you are signed in.

### Why not `get_transcript` or `timedtext`?

- `youtubei/v1/get_transcript` now answers `400 FAILED_PRECONDITION` for web clients.
- `/api/timedtext` caption URLs return an empty body unless the request carries a proof-of-origin token.
- `get_panel` needs neither, and works on private and draft videos you own.

## Usage

1. Open **https://studio.youtube.com**, signed in to the channel. Open DevTools (Cmd+Opt+J or Ctrl+Shift+J).
2. Optional: set options first, for example `YTDT_CONFIG = { sinceDays: 365, minSeconds: 60 }`.
3. Paste `list-videos.js` and press Enter. It downloads `videos.json` and copies the list to your clipboard.
4. Open **https://www.youtube.com** in the same browser and open DevTools.
5. Type `YTDT_VIDEOS = `, paste the clipboard, and press Enter.
6. Paste `fetch-transcripts.js` and press Enter. It downloads `transcripts.json`.

Throughput is about 30 videos per second at the default concurrency of 6. Lower `YTDT_CONFIG.concurrency` if you see failures.

## Output

`transcripts.json` maps each video ID to:

```json
{ "id": "…", "title": "…", "status": "ok", "segments": [{ "t": 12.5, "text": "…" }] }
```

`status` is `ok`, `none` (YouTube has no auto-captions for that video, for example silent or very new uploads), or `failed`.

## Notes

- **Only your own videos.** Private and draft transcripts are visible only to the owner's signed-in session.
- **Auto-captions only appear after processing.** Very recent uploads, and videos without clear speech, have none.
- **These are internal endpoints.** They are undocumented and may change. If a request shape stops working, open *Show transcript* with the DevTools Network tab open and compare.
- **No speaker labels.** The transcripts are YouTube's ASR text.
- Pasting scripts into DevTools is powerful. Read these two files before you run them. They are short on purpose.

## License

MIT
