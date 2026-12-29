# AI Ad Creative Studio

**Turn product photos into ready-to-run ads.**

For D2C and e-commerce teams who need more ad creative without a big design team. Upload product photos and a short brief, get storylines, static ads and video ads back.

**Try it first:** see the tool page at https://ansaridanish.com/tools/ai-ad-creative-studio before installing anything. You will need your own API keys for the AI providers you choose, and you pay them directly for what you generate.

By [Mohd Danish](https://ansaridanish.com), Head of Performance Marketing. Free and open source, MIT licence.


**Free, open-source, self-hosted studio for AI ad creatives.** Add product photos and a short brief. AI writes ad concepts with scene-by-scene scripts, or you write your own. Then generate **static ads** or **multi-scene video ads** with **Seedance**, **Gemini Omni**, **Kling** and other leading models, using **your own API keys**.

Built for performance marketers who want more creative variations to test without an agency retainer, and without handing product images to yet another SaaS.

**[About the tool →](https://ansaridanish.com/tools/ai-ad-creative-studio)** · Built by [Mohd Danish](https://ansaridanish.com)

---

## How it works

```
Product photos + brief + reference ads
        │
        ▼
 AI storyline: concepts → scenes (visual, camera move, on-screen text, voiceover)
        │
        ├── Static: image model → N ad variations (with or without headline, offer and CTA)
        │
        └── Video: for each scene
                image model → first frame with the real product
                video model → animated scene (native audio optional)
              ffmpeg → one MP4 in 9:16, 4:5, 1:1 or 16:9
```

1. **Brief.**
   - Upload product photos, or import them from a product page URL. Shopify product pages and any page with schema.org product data work.
   - Add a logo, the audience, objective, offer, CTA, tone, language and format.
   - Add brand rules: claims to avoid, must-show elements.
2. **Reference ads (optional).** Upload up to 3 ads you like. Gemini watches them and notes the hook, pacing, camera style and sound, so your storyline follows a proven structure without copying it.
3. **Story.** "Write with AI" produces several concepts on different angles, such as problem/solution, demo, routine or comparison. Each concept has:
   - a hook for the first two seconds;
   - a storyline and a headline;
   - 4–8 second scenes, each with visual, camera motion, on-screen text and voiceover.

   Edit anything, or write your own from scratch.
4. **Create.** Choose a concept, then static or video, then the models.
   - **Video:** each scene gets a product-accurate **first frame** from an image model, which the video model then animates. That keeps your real product on screen instead of a lookalike. Scenes run in parallel and are joined into one MP4.
   - **Static:** 1–6 variations per concept, with the model drawing the headline, offer and CTA, or clean visuals for your own text.
5. **Library.** Play and download everything. Regenerate a single scene without redoing the whole video.

## Models

| Use | Provider | Models | Key |
|---|---|---|---|
| **Video** (default) | ByteDance **Seedance** via BytePlus ModelArk | Seedance 2.0, 2.0 Fast, 2.5 | `ARK_API_KEY` |
| Video | Google **Gemini Omni** | Gemini Omni Flash | `GEMINI_API_KEY` |
| Video | **Kling** and more via fal.ai | Kling 4.0, Kling 3.0 Turbo Pro / Standard | `FAL_KEY` |
| Images / first frames | Google **Nano Banana** | Nano Banana 2, Nano Banana Pro | `GEMINI_API_KEY` |
| Images / first frames | **OpenAI** | GPT Image 2 | `OPENAI_API_KEY` |
| Images / first frames | ByteDance **Seedream** | Seedream 5.0 | `ARK_API_KEY` |
| Storylines | Gemini, Claude or OpenAI | configurable | any of the above |
| Reference video analysis | Gemini | configurable | `GEMINI_API_KEY` |

You only need the keys you use. A minimal setup is **`ARK_API_KEY`** (Seedance video and Seedream images) plus **`GEMINI_API_KEY`** (storylines, first frames, reference analysis).

Notes:
- **Seedance** scenes can run 4–15 s in any aspect ratio, with native audio. BytePlus requires a Seedance resource pack on your account.
- **Gemini Omni** outputs 9:16 or 16:9. Square and 4:5 are cropped from 9:16.
- **Kling via fal** renders 5 or 10 s scenes. Any other fal video model ID can be used by setting it as the model; set `FAL_IMAGE_FIELD` if that model names its image input differently.
- OpenAI's Sora video API was shut down in September 2026, so OpenAI is used for images only.

Model lists change often. If a provider renames a model, choose another in the dropdown or edit `src/lib/providers/catalog.ts`.

## Run it

It needs a server with a disk. It stores uploads and finished ads, runs long video jobs and joins clips with ffmpeg (bundled through `ffmpeg-static`). Serverless hosts are not a good fit, because video generation can take several minutes.

### Docker

```bash
git clone https://github.com/thenish444/ai-ad-creative-studio.git
cd ai-ad-creative-studio
cp .env.example .env      # set DASHBOARD_PASSWORD and your model keys
docker compose up -d
```

Open http://your-server:3000, or put it on a subdomain such as `studio.yourbrand.com` with HTTPS in front (Caddy, Nginx, Cloudflare).

Any VPS works; 2 GB RAM is plenty. So does Railway, Render or Fly.io with a volume mounted at `/data`.

### Without Docker

```bash
npm install
npm run build
DASHBOARD_PASSWORD=… GEMINI_API_KEY=… ARK_API_KEY=… npm start
```

Node 20 or newer.

## Costs

The software is free (MIT). Generation is billed by each provider to your own account. Rough guide:
- Images cost cents each.
- Video is billed per second of output and depends heavily on model and resolution.
- Draft at 480p/720p with the "Fast" models, then re-render winners at 1080p.

Check each provider's current pricing page before large runs.

## Tips for better ads

- **Upload 3–6 clean product photos:** front, side, packaging, in use. More angles mean a more accurate product.
- **Put only true facts in "What it is":** the storyline uses nothing else, and is told never to invent claims.
- **Keep on-screen text short and add it in your editor (CapCut, Premiere).** Video models often misspell text inside the video.
- **Keep first frames on.** They hold the product's look far better than text prompts alone. Use "Skip first frames" for quick drafts.
- **Regenerate single scenes** instead of whole videos. The final MP4 is rebuilt automatically.

## FAQ

**Is it free?**
Yes, MIT licensed. You pay only for your server and for what you generate with each provider.

**Which video model should I use?**
- **Seedance 2.0** is the default: flexible durations (4–15 s), every aspect ratio and native audio.
- **Gemini Omni** is strong at physics, motion and sound.
- **Kling** is great for product motion.

Try the same concept on two models and keep the winner.

**Does it keep my product accurate?**
Each scene starts from a first frame generated from your product photos, and every prompt tells the model to reproduce the product exactly. Always review before running ads.

**Can I use my own script?**
Yes. Click "Write my own" in Story and fill in the scenes.

**What about Meta ad policy?**
Prompts avoid before/after, medical and financial claims and real people. You are still responsible for what you publish.

## Development

```bash
npm run dev
npm test        # request payloads for every provider, parsing, prompts
```

The code is organised as follows:

- `src/lib/providers/`: one file each for image and video providers, plus the model catalogue.
- `src/lib/run.ts`: the generation pipeline.
- `src/lib/media.ts`: ffmpeg.
- `src/lib/llm.ts`: storylines and reference analysis.

Set `*_BASE_URL` variables to point at an API gateway or a local mock.

## License

[MIT](LICENSE) © Mohd Danish
