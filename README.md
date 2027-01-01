# Grainy

A film camera for your phone. Photos and video with live film looks, grain and an orange date stamp, in the browser.

**Open it on your phone: https://barondv.github.io/grainy/**

On iPhone, open the link in Safari, tap Share, then Add to Home Screen for the full screen. It needs iOS 16.4 or later for video.

- **Your shots stay on your phone.** Nothing is uploaded. They wait in the app's roll until you save them to Photos, so save before deleting the app.
- **Six films follow recipes photographers shared online**, by Fuji X Weekly, Emadeluca89, Gr.scha, Osanbilgi and giuseppearts, matched by eye.
- **Compare every film at once**, live from your camera, before you pick one.
- **Adjust any film** (brightness, warmth, highlights, shadows, colour, grain, glow) and save it as a film of your own.
- **Open photos and videos you already have** and give them the same looks.

Grainy isn't made by or connected with Fujifilm. Its films are independent looks inspired by Fujifilm's film simulations, whose names belong to Fujifilm. The makers of the recipes aren't connected with it either.

## For developers

Plain HTML, CSS and JavaScript with no build step. `film.js` holds the looks and the WebGL renderer, `video.js` turns recordings and files into MP4, `app.js` runs the camera and screens, and `sw.js` opens the app offline.

Run the tests with `npm install`, `npx playwright install`, then `npm test`. They need `ffmpeg`. Every push to `main` runs them and publishes only if they pass.

Third-party code in `lib/` and the Barlow font in `fonts/` keep their own licences, included beside them. Test pictures are from the Kodak Lossless True Color Image Suite.
