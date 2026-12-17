# Time-lapse video

A video of the model being built, made in the browser. The [README](../README.md) links here.

Choose **File › Time-lapse video…** to film your model going together, brick by brick, for a clip to share.

- **Order:** "As you built it" replays the order you placed the bricks; "Bottom up" builds layer by layer, as the instructions do.
- **Length:** 5 to 60 seconds. However many bricks the model has, they arrive evenly over the video, each dropping into place, and the finished model stays on screen for the last couple of seconds.
- **Shape and size:** landscape (16:9), square, or portrait (9:16) for phones, at 1080p or 720p, 30 frames a second.
- **Camera:** it starts on the side you are looking from, at about the same height (kept between a low and a high angle), and circles the model: once round for 20 seconds or more, part of the way for shorter videos. Untick the option to keep it still. It stays at one distance all the way round, as near as it can while keeping the whole model in the picture.
- **Brick count:** "312 / 1,504 bricks" in a corner as the bricks arrive, unless you turn it off.

The video is made in your browser and saved to your downloads: an MP4 (H.264), or a WebM where the browser can't make MP4. On a computer with a graphics card, a 10-second 1080p video of a model of a few thousand bricks takes a few seconds; bigger models take longer, and software graphics much longer.

Frames are drawn offscreen in the editor's light and encoded with WebCodecs and [Mediabunny](https://mediabunny.dev) (MPL-2.0), which loads only when you make a video.
