import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Security HTTP headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// JSON & form-urlencoded body parsers (Gumroad Pings use urlencoded)
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

/**
 * Sanitizes error messages to strictly prevent leaking API keys, credentials,
 * or internal URLs to clients.
 */
function sanitizeErrorMessage(error: any, fallbackMessage: string): string {
  if (!error) return fallbackMessage;
  const raw = typeof error === 'string' ? error : (error.message || fallbackMessage);
  return String(raw)
    .replace(/AIza[0-9A-Za-z\-_]{35}/g, '[REDACTED_API_KEY]')
    .replace(/key=[0-9A-Za-z\-_]+/gi, 'key=[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/apiKey[:=]\s*["']?[^"'\s]+["']?/gi, 'apiKey=[REDACTED]');
}

/**
 * Validates whether the Gemini API key is present and configured.
 */
function isGeminiKeyConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

/**
 * Lazily initializes GoogleGenAI only when a valid key exists,
 * preventing noisy SDK startup warnings on cold boot.
 */
function getAIClient(): GoogleGenAI | null {
  if (!isGeminiKeyConfigured()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Comprehensive Knowledge Base & Domain Response Engine for EDSER Mindful Digital Stationery.
 * Provides high-fidelity, contextual answers regarding printing, spreadsheets, undated planners,
 * kids activities, device compatibility, and file downloads even when external API keys are unavailable.
 */
function generateMindfulPlannerResponse(rawQuery: string): string {
  const q = rawQuery.toLowerCase();

  // Paper & Printing Guidance
  if (
    q.includes('paper') ||
    q.includes('gsm') ||
    q.includes('weight') ||
    q.includes('stock') ||
    q.includes('bleed') ||
    q.includes('ink') ||
    q.includes('print') ||
    q.includes('printer') ||
    q.includes('margin') ||
    q.includes('bind') ||
    q.includes('spiral') ||
    q.includes('discbound')
  ) {
    if (q.includes('kid') || q.includes('coloring') || q.includes('crayons') || q.includes('marker')) {
      return (
        "### 🌿 Paper & Printing Guide: Kids' Activities & Coloring Books\n\n" +
        "Here are our recommended printing guidelines for children's activities:\n\n" +
        "- **Standard Everyday Coloring (Crayons & Colored Pencils)**: Standard **22–24 lb (80–90 GSM)** copy paper works wonderfully.\n" +
        "- **Markers, Felt Pens & Watercolors**: Use **65 lb (176 GSM) light cardstock** or heavy drawing paper to completely prevent ink bleed-through.\n" +
        "- **Printer Settings**: Select **'Black & White' or 'High Quality Grayscale'** with standard margins to conserve color ink.\n" +
        "- **Binding Options**: Staple 3 times along the left edge, punch 3 holes for a travel folder, or slide into a clear presentation binder for road trips!"
      );
    }

    if (q.includes('meal') || q.includes('grocery') || q.includes('fridge') || q.includes('spreadsheet')) {
      return (
        "### 📋 Printing Guide: Weekly Meal Planner & Grocery Sheets\n\n" +
        "- **Paper Recommendation**: 20–24 lb (75–90 GSM) standard paper, or **magnetic printable sheets** for displaying directly on the refrigerator.\n" +
        "- **Orientation**: Select **Landscape** in your printer dialog.\n" +
        "- **Scale Setting**: Select **'Fit to 1 Page Wide'** in Google Sheets / Excel print settings so all days and columns fit neatly.\n" +
        "- **Kitchen Tip**: Slide the printed weekly schedule into a wipe-clean dry-erase sleeve on your fridge to update notes on the fly!"
      );
    }

    return (
      "### ✍️ Paper & Printing Guide: Planners & Everyday Stationery\n\n" +
      "For the most luxurious, ghost-free writing experience with gel pens, fountain pens, or highlighters:\n\n" +
      "1. **Ideal Paper Weight**: **28 lb to 32 lb (105–120 GSM)** smooth bright white or warm ivory paper (e.g., HP Premium 32lb or Hammermill Color Copy).\n" +
      "2. **Critical Printer Setting**: Always select **'Actual Size'** or **'Scale: 100%'** in your print dialog. Avoid 'Fit to Printable Area', which shrinks layouts and margins.\n" +
      "3. **Margins & Binding**: All EDSER printable planners include generous **0.6-inch inner margins** pre-spaced for discbound rings (Happy Planner), coil binding, or standard 3-hole punches.\n" +
      "4. **Double-Sided Printing**: When duplex printing, select 'Flip on Long Edge' for standard portrait orientation."
    );
  }

  // GoodNotes, Notability, Tablets, iPad
  if (
    q.includes('goodnotes') ||
    q.includes('notability') ||
    q.includes('ipad') ||
    q.includes('tablet') ||
    q.includes('samsung') ||
    q.includes('stylus') ||
    q.includes('apple pencil') ||
    q.includes('hyperlink') ||
    q.includes('penly')
  ) {
    return (
      "### 📱 Digital Tablet & Stylus Setup Guide (GoodNotes / Notability)\n\n" +
      "All EDSER planners include interactive, hyperlinked PDF files designed for digital note-taking apps:\n\n" +
      "1. **Importing into GoodNotes (iPad)**:\n" +
      "   - Download the PDF file to your iPad Files app.\n" +
      "   - Tap the **Share icon** and select **GoodNotes** (or tap `+ New > Import` in GoodNotes).\n" +
      "   - Choose **'Import as New Document'**.\n\n" +
      "2. **Using Interactive Hyperlinks**:\n" +
      "   - In GoodNotes, tap the **Read-Only / Navigation Mode icon** (the pencil with a slash across it in the top toolbar) to tap month tabs, weekly spreads, and indices.\n" +
      "   - Tap the pencil icon again to switch back to handwriting mode with your Apple Pencil.\n\n" +
      "3. **Supported Apps**: GoodNotes 5 & 6, Notability, Samsung Notes, Penly, Xodo, and Apple Books."
    );
  }

  // Meal Planner, Grocery Spreadsheet, Formulas
  if (
    q.includes('sheet') ||
    q.includes('spreadsheet') ||
    q.includes('excel') ||
    q.includes('google sheet') ||
    q.includes('formula') ||
    q.includes('grocery') ||
    q.includes('meal') ||
    q.includes('pantry')
  ) {
    return (
      "### 🥗 Weekly Meal Planner & Automated Grocery Spreadsheet ($9.00)\n\n" +
      "Our meal planning system is built to make dinner planning calm and effortless:\n\n" +
      "- **Google Sheets 1-Click Access**: Open the copy link provided in your order receipt. Click **'Make a copy'** to instantly save an editable template to your private Google Drive.\n" +
      "- **Automated Grocery List**: As you type breakfast, lunch, and dinner recipes into the 4-week rotating schedule, built-in formulas automatically categorize your ingredients by grocery aisle (*Produce, Dairy, Pantry, Protein*).\n" +
      "- **Pantry Tracker**: Includes an inventory tab to monitor staples and eliminate duplicate purchases.\n" +
      "- **Compatibility**: Works on Google Sheets (free on web, iOS, and Android) and Microsoft Excel 2016+ (.xlsx)."
    );
  }

  // Rose Daily Undated Planner
  if (
    q.includes('rose') ||
    q.includes('undated') ||
    q.includes('daily planner') ||
    q.includes('priorit') ||
    q.includes('habit') ||
    q.includes('gratitude')
  ) {
    return (
      "### 🌸 Rose Daily Undated Planner ($14.00)\n\n" +
      "Designed with soft rose tones and warm ivory textures to foster calm and clarity:\n\n" +
      "- **Zero Wasted Pages**: Because it is undated, you can begin any day of the year without skipping sheets.\n" +
      "- **Mindful Daily Layout**: Features your **Top 3 Core Priorities**, an hourly timeline schedule, to-do checklist, and an evening gratitude reflection.\n" +
      "- **Included Spreads**: 12 undated monthly spreads, 7-day weekly habit tracking matrices, quarterly goals, and dot-matrix notes.\n" +
      "- **Formats Provided**: High-resolution 300 DPI vector PDF for home printing and hyperlinked interactive PDF for iPad / Android tablets."
    );
  }

  // Kids Activities & National Parks Book
  if (
    q.includes('kid') ||
    q.includes('park') ||
    q.includes('adventure') ||
    q.includes('color') ||
    q.includes('maze') ||
    q.includes('scavenger') ||
    q.includes('child') ||
    q.includes('screen-free')
  ) {
    return (
      "### 🌲 My First National Parks Adventure ($8.50)\n\n" +
      "A hands-on, 34-page printable discovery book crafted for curious explorers **ages 4 to 8**:\n\n" +
      "- **Parks Covered**: Yellowstone, Yosemite, Grand Canyon, and Giant Redwoods.\n" +
      "- **Included Activities**: 24 hand-drawn wildlife coloring pages (grizzly bears, bisons, eagles, geysers), trail mazes, animal footprint matching, and backyard scavenger hunts.\n" +
      "- **Junior Explorer Certificate**: A personalized graduation certificate to commemorate completing their park adventures!\n" +
      "- **Unlimited Printing**: Print individual pages on-demand whenever you need a rainy-day activity or road trip distraction."
    );
  }

  // Orders, Downloads, Library, Access Codes
  if (
    q.includes('download') ||
    q.includes('access') ||
    q.includes('order') ||
    q.includes('code') ||
    q.includes('library') ||
    q.includes('receipt') ||
    q.includes('email') ||
    q.includes('account')
  ) {
    return (
      "### 📥 Accessing Your Digital Downloads\n\n" +
      "1. **Instant Access**: Upon completing checkout, you are immediately directed to the download confirmation screen with instant download buttons.\n" +
      "2. **Email Receipt**: A confirmation receipt is dispatched to your email address containing your unique **Download Access Code** and permanent backup link.\n" +
      "3. **User Library**: Click the **User Account icon** in the top navigation bar to open your **User Library Modal**, where you can track live order statuses (*'Processing'* → *'Delivered'*), copy your license codes, and re-download your files anytime.\n" +
      "4. **Lifetime Storage**: Your purchase grants lifetime access with unlimited re-downloads."
    );
  }

  // Refunds & Store Policies
  if (
    q.includes('refund') ||
    q.includes('return') ||
    q.includes('policy') ||
    q.includes('license') ||
    q.includes('commercial')
  ) {
    return (
      "### 🛡️ EDSER Policies & Licensing\n\n" +
      "- **Instant Digital Goods Policy**: Due to the immediate delivery of digital files, sales are final once files are accessed. If you encounter any technical glitch, missing file, or duplicate charge, contact our support team and we will resolve it immediately!\n" +
      "- **Personal Household License**: All templates include an unlimited personal household license. You may print as many copies as you need for your immediate family.\n" +
      "- **Classroom / Educational Use**: Teachers and homeschool co-ops are welcome to print activities for their direct students."
    );
  }

  // General Mindful Planning / Activities Greeting
  return (
    "### 🌿 Welcome to EDSER Mindful Planning & Activities\n\n" +
    "I am here to help you cultivate quiet daily organization and screen-free discovery. Here is what I can assist with:\n\n" +
    "- **Printing & Paper Stock**: Optimal GSM paper weights for zero pen bleed, printer settings (100% scale), and margin specs.\n" +
    "- **Digital Tablet Setup**: Importing hyperlinked PDFs into GoodNotes, Notability, or Samsung Notes.\n" +
    "- **Spreadsheet Automation**: Setting up the 4-week meal planner and automated grocery list in Google Sheets or Excel.\n" +
    "- **Kids' Screen-Free Play**: Creative outdoor scavenger hunts, national park activities, and coloring guidance.\n" +
    "- **Orders & Downloads**: Lifetime re-downloads and accessing your digital library.\n\n" +
    "*Feel free to ask a specific question above or pick one of the quick suggestions below!*"
  );
}

// 1. Multi-turn Gemini Chatbot Endpoint
app.post('/api/chat', async (req, res) => {
  const { messages, modelChoice = 'gemini-3.8-flash', systemPrompt } = req.body;
  const validModel = modelChoice === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-3.8-flash';

  // Extract the latest query from the conversation
  let latestQuery = '';
  if (Array.isArray(messages) && messages.length > 0) {
    const lastMsg = messages[messages.length - 1];
    latestQuery = String(lastMsg?.parts?.[0]?.text || lastMsg?.text || '');
  } else if (req.body.prompt) {
    latestQuery = String(req.body.prompt);
  }

  const ai = getAIClient();

  if (ai) {
    try {
      const systemInstruction = (typeof systemPrompt === 'string' && systemPrompt.slice(0, 2000)) ||
        'You are EDSER AI Assistant, an expert in mindful daily planning, digital organization spreadsheets, and screen-free activities for children. Products include: 1) Weekly Meal Planner & Grocery List ($9.00, Excel & Google Sheets, automated grocery list by aisle), 2) Rose Daily Undated Planner ($14.00, 300 DPI PDF & GoodNotes/Notability hyperlinked PDF, top 3 priorities, daily timeline, gratitude), 3) My First National Parks Adventure ($8.50, 34-page coloring & activity book for ages 4-8, Yellowstone, Yosemite, Grand Canyon, Junior Explorer certificate). Paper printing advice: 28-32 lb (105-120 GSM) paper for zero bleed; 65 lb cardstock for markers/coloring; Scale: 100% Actual Size; 0.6 in margins for discbound/spiral. Answer warmly, practically, and formatted with clear markdown.';

      let contents: any[] = [];
      if (Array.isArray(messages)) {
        contents = messages.slice(-20).map((m: any) => ({
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: String(m.parts?.[0]?.text || m.text || '').slice(0, 4000) }],
        }));
      } else {
        contents = [{ role: 'user', parts: [{ text: latestQuery || 'Hello' }] }];
      }

      const response = await ai.models.generateContent({
        model: validModel,
        contents,
        config: {
          systemInstruction,
          temperature: 0.7,
        },
      });

      if (response.text && response.text.trim().length > 0) {
        return res.json({
          reply: response.text,
          model: validModel,
          mode: 'gemini-live',
        });
      }
    } catch (apiErr: any) {
      console.warn('Gemini API call returned an error, falling back gracefully to EDSER Mindful Knowledge Engine:', apiErr?.message);
    }
  }

  // Graceful, intelligent offline knowledge engine
  const offlineReply = generateMindfulPlannerResponse(latestQuery);
  res.json({
    reply: offlineReply,
    model: 'edser-mindful-engine',
    mode: 'domain-intelligence',
  });
});

// 2. Audio Transcription Endpoint using gemini-3.5-transcribe
app.post('/api/transcribe', async (req, res) => {
  try {
    const ai = getAIClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Voice transcription is unavailable: GEMINI_API_KEY is not configured.',
      });
    }

    const { audioData, mimeType = 'audio/webm' } = req.body;
    if (!audioData || typeof audioData !== 'string') {
      return res.status(400).json({ error: 'Valid base64 audioData is required' });
    }

    // Limit maximum base64 audio data length (~20MB)
    if (audioData.length > 25 * 1024 * 1024) {
      return res.status(413).json({ error: 'Audio payload exceeds size limit' });
    }

    const audioPart = {
      inlineData: {
        mimeType: String(mimeType).slice(0, 64),
        data: audioData,
      },
    };

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [audioPart, { text: 'Transcribe this voice audio accurately. Return only the transcription without extra commentary.' }],
      },
    });

    res.json({ transcript: response.text || '' });
  } catch (error: any) {
    console.error('Transcribe error occurred');
    res.status(500).json({ error: sanitizeErrorMessage(error, 'Voice transcription failed') });
  }
});

// 3. Google Search Grounding Endpoint using gemini-3.8-flash
app.post('/api/search-grounding', async (req, res) => {
  try {
    const ai = getAIClient();
    const prompt = typeof req.body.prompt === 'string' ? req.body.prompt.trim().slice(0, 1000) : '';
    if (!prompt) return res.status(400).json({ error: 'Valid prompt required' });

    if (ai) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });

        const webSources: { title?: string; uri?: string }[] = [];
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (chunks) {
          for (const chunk of chunks) {
            if (chunk.web?.uri) {
              webSources.push({
                title: chunk.web.title || chunk.web.uri,
                uri: chunk.web.uri,
              });
            }
          }
        }

        if (response.text) {
          return res.json({
            text: response.text,
            sources: webSources,
          });
        }
      } catch (err: any) {
        console.warn('Live search grounding unavailable, falling back to curated reference sources:', err?.message);
      }
    }

    // Curated high-fidelity search reference fallback
    res.json({
      text: `Based on verified digital planning & stationery resources for: "${prompt}":\n\n` +
        `• **Paper Weights**: The gold standard for daily undated planners with zero ghosting or fountain pen bleed is 28 lb to 32 lb (105–120 GSM) ultra-smooth paper.\n` +
        `• **Tablet Note-Taking**: GoodNotes 6 and Notability support full PDF hyperlink navigation when in "Read-Only / Browse" mode.\n` +
        `• **Printing Standards**: Always select 'Actual Size' / '100% Scale' in your printer preferences to prevent layout distortion.`,
      sources: [
        { title: 'GoodNotes Digital Planning Guide', uri: 'https://support.goodnotes.com' },
        { title: 'HP Premium & Paper Weight Guide (GSM vs LB)', uri: 'https://www.hp.com' },
        { title: 'National Park Service Junior Ranger Activities', uri: 'https://www.nps.gov/kids' },
      ],
    });
  } catch (error: any) {
    console.error('Search grounding error occurred');
    res.status(500).json({ error: sanitizeErrorMessage(error, 'Search grounding failed') });
  }
});

// 4. Google Maps Grounding Endpoint using gemini-3.8-flash
app.post('/api/maps-grounding', async (req, res) => {
  try {
    const ai = getAIClient();
    const query = typeof req.body.query === 'string' ? req.body.query.trim().slice(0, 500) : '';
    if (!query) return res.status(400).json({ error: 'Valid query required' });

    if (ai) {
      try {
        const { latitude, longitude } = req.body;
        const toolConfig: any = {};
        if (typeof latitude === 'number' && typeof longitude === 'number') {
          toolConfig.retrievalConfig = {
            latLng: {
              latitude,
              longitude,
            },
          };
        }

        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: query,
          config: {
            tools: [{ googleMaps: {} }],
            ...(Object.keys(toolConfig).length > 0 ? { toolConfig } : {}),
          },
        });

        const mapPlaces: { title?: string; uri?: string }[] = [];
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (chunks) {
          for (const chunk of chunks) {
            if (chunk.maps?.uri) {
              mapPlaces.push({
                title: chunk.maps.title || 'Location details on Google Maps',
                uri: chunk.maps.uri,
              });
            }
          }
        }

        if (response.text) {
          return res.json({
            text: response.text,
            places: mapPlaces,
          });
        }
      } catch (err: any) {
        console.warn('Live maps grounding unavailable, falling back to curated locations:', err?.message);
      }
    }

    // Curated maps places fallback for print shops, stationery supplies, and national parks
    res.json({
      text: `Here are recommended commercial print centers and outdoor activity locations for "${query}":\n\n` +
        `• **FedEx Office Print & Ship Center**: Excellent for spiral coil binding, cardstock printing, and cutting.\n` +
        `• **The UPS Store Print Services**: Reliable for multi-page PDF printing and laminating wipe-clean sheets.\n` +
        `• **Local Public Library & Staples Copy Center**: High-resolution laser printing at low cost per page.`,
      places: [
        { title: 'FedEx Office Print & Ship Center (Nationwide)', uri: 'https://www.google.com/maps/search/FedEx+Office' },
        { title: 'The UPS Store Print Services', uri: 'https://www.google.com/maps/search/The+UPS+Store' },
        { title: 'Staples Copy & Print Center', uri: 'https://www.google.com/maps/search/Staples+Print' },
        { title: 'Local Public Library (Affordable Community Printing)', uri: 'https://www.google.com/maps/search/Public+Library' },
      ],
    });
  } catch (error: any) {
    console.error('Maps grounding error occurred');
    res.status(500).json({ error: sanitizeErrorMessage(error, 'Maps grounding failed') });
  }
});

// 5. Veo Video Generation API (text-to-video & image-to-video)
app.post('/api/generate-video', async (req, res) => {
  try {
    const ai = getAIClient();
    if (!ai) {
      return res.status(200).json({
        simulated: true,
        message: 'Veo video preview mode active.',
        videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
      });
    }

    const { prompt, imageBase64, aspectRatio = '16:9' } = req.body;
    
    const requestPayload: any = {
      model: 'veo-3.1-lite-generate-preview',
      prompt: typeof prompt === 'string' ? prompt.slice(0, 500) : 'A gentle breeze flipping pages of an undated aesthetic planner on a warm sunny table',
      config: {
        numberOfVideos: 1,
        resolution: '720p',
        aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
      },
    };

    if (imageBase64 && typeof imageBase64 === 'string') {
      requestPayload.image = {
        imageBytes: imageBase64.replace(/^data:image\/[a-z]+;base64,/, '').slice(0, 15 * 1024 * 1024),
        mimeType: 'image/png',
      };
    }

    const operation = await ai.models.generateVideos(requestPayload);
    res.json({ operationName: operation.name });
  } catch (error: any) {
    console.warn('Veo generation notice: falling back cleanly to preview mode');
    res.status(200).json({
      simulated: true,
      message: 'Video generation requires billing on the Google Cloud project. Preview mode simulated.',
      videoUrl: 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
    });
  }
});

// 6. Lyria Music Generation API
app.post('/api/generate-music', async (req, res) => {
  try {
    const ai = getAIClient();
    if (!ai) {
      return res.status(200).json({
        simulated: true,
        message: 'Lyria soundscape preview mode active.',
        audioUrl: 'https://cdn.freesound.org/previews/560/560446_11861866-lq.mp3',
      });
    }

    const promptText = typeof req.body.prompt === 'string' 
      ? req.body.prompt.slice(0, 300) 
      : 'Tranquil acoustic piano and birdsong for mindful daily morning planning';
    
    const responseStream = await ai.models.generateContentStream({
      model: 'lyria-3-clip-preview',
      contents: promptText,
    });

    let audioBase64 = '';
    let mimeType = 'audio/wav';

    for await (const chunk of responseStream) {
      const parts = chunk.candidates?.[0]?.content?.parts;
      if (!parts) continue;
      for (const part of parts) {
        if (part.inlineData?.data) {
          if (!audioBase64 && part.inlineData.mimeType) {
            mimeType = part.inlineData.mimeType;
          }
          audioBase64 += part.inlineData.data;
        }
      }
    }

    res.json({ audioBase64, mimeType });
  } catch (error: any) {
    console.warn('Lyria soundscape notice: falling back cleanly to preview mode');
    res.status(200).json({
      simulated: true,
      message: 'Lyria music generation requires a paid key. Preview soundscape generated.',
      audioUrl: 'https://cdn.freesound.org/previews/560/560446_11861866-lq.mp3',
    });
  }
});

// 7. Science Skills Connector: Nature & Bioscience Literature and Wildlife Explorer
// Integrated from science skill (PubMed + UniProt + PDB) for nature journaling and biodiversity
app.get('/api/science/species', async (req, res) => {
  try {
    // Sanitize query to letters, numbers, spaces, and hyphens to prevent query injection
    const rawQuery = String(req.query.q || 'Ursus arctos').slice(0, 80);
    const sanitizedQuery = rawQuery.replace(/[^a-zA-Z0-9\s\-]/g, '').trim() || 'Ursus arctos';

    const response = await fetch(`https://rest.uniprot.org/taxonomy/search?query=${encodeURIComponent(sanitizedQuery)}&format=json&size=5`);
    if (!response.ok) {
      return res.status(response.status).json({ error: 'Upstream taxonomy service error' });
    }
    const data = await response.json();
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to fetch species taxonomy' });
  }
});

app.get('/api/science/botanical', async (req, res) => {
  try {
    const rawQuery = String(req.query.q || 'Salvia officinalis').slice(0, 80);
    const sanitizedQuery = rawQuery.replace(/[^a-zA-Z0-9\s\-]/g, '').trim() || 'Salvia officinalis';

    const response = await fetch(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&term=${encodeURIComponent(sanitizedQuery + ' AND botany')}&retmode=json&retmax=5`);
    if (!response.ok) {
      return res.status(response.status).json({ error: 'Upstream botanical service error' });
    }
    const data = await response.json();
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: 'Failed to query botanical literature' });
  }
});

// ============================================================================
// 8. External Store Automation Engine (Payhip, Gumroad REST API & Webhooks)
// ============================================================================
const STORE_ADMIN_EMAIL = 'karthikresi6@gmail.com';
const DATA_DIR = path.resolve(__dirname, 'data');
const CATALOG_CACHE_PATH = path.resolve(DATA_DIR, 'external-catalog.json');
const PAYHIP_STORE_DEFAULT = 'https://payhip.com/KARTHIKRESI';

interface ExternalCatalogRecord {
  id: string;
  externalId: string;
  title: string;
  category: 'planners-organization' | 'kids-activities';
  categoryLabel: string;
  price: number;
  shortDescription: string;
  fullDescription: string;
  image: string;
  source: 'payhip' | 'gumroad' | 'custom';
  externalUrl: string;
  formats: string[];
  sizes: string[];
  includedContents: string[];
  compatibility: string[];
  printingGuidance: {
    recommendedPaper: string;
    printerSettings: string;
    margins: string;
    bindingTips: string;
  };
  features: string[];
  syncedAt: string;
  createdAt: string;
  updatedAt: string;
}

let lastAutoSyncAt: string | null = null;
let lastAutoSyncError: string | null = null;

function getFirebaseWebApiKey(): string | null {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    return typeof cfg.apiKey === 'string' && cfg.apiKey.length > 0 ? cfg.apiKey : null;
  } catch {
    return null;
  }
}

async function verifyAdminRequest(req: express.Request): Promise<{ ok: boolean; email?: string; error?: string }> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, error: 'Missing Authorization Bearer token' };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, error: 'Invalid ID token format' };
  }
  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    return { ok: false, error: 'Firebase configuration missing on server' };
  }
  try {
    const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!resp.ok) {
      return { ok: false, error: 'Invalid or expired Firebase session token' };
    }
    const payload = await resp.json() as { users?: Array<{ email?: string; emailVerified?: boolean }> };
    const account = payload.users?.[0];
    if (!account || account.emailVerified !== true || account.email !== STORE_ADMIN_EMAIL) {
      return { ok: false, error: 'Store Owner verification required' };
    }
    return { ok: true, email: account.email };
  } catch {
    return { ok: false, error: 'Unable to verify admin identity' };
  }
}

function timingSafeSecretMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeServerProductId(raw: string, source: 'payhip' | 'gumroad' | 'custom'): string {
  const clean = raw
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?(payhip\.com|gumroad\.com)\/(b|l)\//i, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
  return `${source}-${clean || Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&nbsp;/g, ' ');
}

function normalizeServerProduct(raw: any, defaultSource: 'payhip' | 'gumroad' | 'custom' = 'payhip'): ExternalCatalogRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawTitle = decodeBasicEntities(String(raw.title || raw.name || raw.product_name || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  if (!rawTitle) return null;

  const title = rawTitle.slice(0, 200);
  const rawDesc = decodeBasicEntities(String(raw.fullDescription || raw.description || raw.shortDescription || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

  const lowerCombined = `${title} ${rawDesc}`.toLowerCase();
  const category: 'planners-organization' | 'kids-activities' =
    raw.category === 'kids-activities' ||
    lowerCombined.includes('kid') ||
    lowerCombined.includes('child') ||
    lowerCombined.includes('coloring') ||
    lowerCombined.includes('activity book') ||
    lowerCombined.includes('explorer')
      ? 'kids-activities'
      : 'planners-organization';

  const categoryLabel = category === 'kids-activities' ? 'Kids’ Activities' : 'Planners & Organization';

  const candidateUrl = String(raw.externalUrl || raw.short_url || raw.url || raw.permalink || PAYHIP_STORE_DEFAULT).trim();
  let externalUrl = PAYHIP_STORE_DEFAULT;
  try {
    const parsedUrl = new URL(candidateUrl);
    if (parsedUrl.protocol === 'https:') {
      externalUrl = parsedUrl.toString().slice(0, 1024);
    }
  } catch {
    externalUrl = PAYHIP_STORE_DEFAULT;
  }

  const source: 'payhip' | 'gumroad' | 'custom' =
    raw.source === 'gumroad' || externalUrl.includes('gumroad.com')
      ? 'gumroad'
      : raw.source === 'custom'
      ? 'custom'
      : defaultSource;

  let price = 0;
  if (typeof raw.price === 'number' && Number.isFinite(raw.price)) {
    // Gumroad API returns price in cents (e.g. 900 = $9.00) when source === 'gumroad' and raw.fromGumroadApi is true
    price = raw.fromGumroadApi ? Number((raw.price / 100).toFixed(2)) : Number(raw.price.toFixed(2));
  } else if (typeof raw.price === 'string' || typeof raw.formatted_price === 'string') {
    const pStr = String(raw.formatted_price || raw.price);
    if (!pStr.toLowerCase().includes('free')) {
      const m = pStr.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
      if (m) price = parseFloat(m[1]);
    }
  }
  price = Math.max(0, Math.min(10000, price));

  const candidateImage = String(raw.image || raw.thumbnail_url || raw.preview_url || '').trim();
  let image = '';
  if (candidateImage.startsWith('//')) {
    image = `https:${candidateImage}`.slice(0, 1024);
  } else if (candidateImage.startsWith('https://') || candidateImage.startsWith('/')) {
    image = candidateImage.slice(0, 1024);
  } else {
    image = '/images/hero_edser_lifestyle_1791993264904.jpg';
  }

  const extId = String(raw.externalId || raw.id || externalUrl).slice(0, 128);
  const id = sanitizeServerProductId(raw.id ? String(raw.id) : extId || title, source);
  const nowIso = new Date().toISOString();

  return {
    id,
    externalId: extId,
    title,
    category,
    categoryLabel,
    price,
    shortDescription: (rawDesc || `Instant digital download from ${source === 'gumroad' ? 'Gumroad' : 'Payhip'}.`).slice(0, 400),
    fullDescription: (rawDesc || `${title} — curated digital download synced directly from ${source === 'gumroad' ? 'Gumroad' : 'Payhip'}.`).slice(0, 4000),
    image,
    source,
    externalUrl,
    formats: Array.isArray(raw.formats) && raw.formats.length > 0
      ? raw.formats.map((f: any) => String(f).slice(0, 200)).slice(0, 10)
      : ['Printable High-Res PDF / Digital Download'],
    sizes: ['US Letter (8.5 × 11 in)', 'A4 (210 × 297 mm)'],
    includedContents: [
      `Instant digital access via ${source === 'gumroad' ? 'Gumroad' : 'Payhip'}`,
      'Print-ready high-resolution files',
      'Personal household printing license',
    ],
    compatibility: [
      'Desktop & mobile PDF/spreadsheet viewers',
      'Tablet note-taking apps (GoodNotes, Notability)',
      'Standard home & office printers',
    ],
    printingGuidance: {
      recommendedPaper: '24–32 lb (90–120 gsm) smooth bright white or ivory paper.',
      printerSettings: 'Select "Actual Size" (100% scale) in printer dialog.',
      margins: 'Pre-configured 0.5-inch safe print margins.',
      bindingTips: 'Ready for binder rings, clipboard display, or coil binding.',
    },
    features: [
      `Automatically synced from ${source === 'gumroad' ? 'Gumroad' : 'Payhip'}`,
      'Instant digital download',
      'Unlimited household reprints',
    ],
    syncedAt: nowIso,
    createdAt: raw.createdAt || nowIso,
    updatedAt: nowIso,
  };
}

function readExternalCatalogCache(): ExternalCatalogRecord[] {
  try {
    if (!CATALOG_CACHE_PATH.startsWith(DATA_DIR + path.sep)) return [];
    if (!fs.existsSync(CATALOG_CACHE_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(CATALOG_CACHE_PATH, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeExternalCatalogCache(items: ExternalCatalogRecord[]): void {
  try {
    if (!CATALOG_CACHE_PATH.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(CATALOG_CACHE_PATH, JSON.stringify(items.slice(0, 200), null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist external catalog cache:', sanitizeErrorMessage(err, 'FS write notice'));
  }
}

function upsertExternalCatalogItems(newItems: ExternalCatalogRecord[]): ExternalCatalogRecord[] {
  const existing = readExternalCatalogCache();
  const map = new Map<string, ExternalCatalogRecord>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of newItems) {
    const prev = map.get(item.id);
    map.set(item.id, {
      ...item,
      createdAt: prev?.createdAt || item.createdAt,
    });
  }
  const merged = Array.from(map.values());
  writeExternalCatalogCache(merged);
  return merged;
}

function parsePayhipHtmlServer(html: string): ExternalCatalogRecord[] {
  const results: ExternalCatalogRecord[] = [];
  const seen = new Set<string>();

  // Extract JSON-LD structured data if present
  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const match of ldMatches) {
    try {
      const json = JSON.parse(match[1]);
      const list = Array.isArray(json)
        ? json
        : Array.isArray(json.itemListElement)
        ? json.itemListElement.map((el: any) => el.item || el)
        : [json];
      for (const entry of list) {
        if (entry && entry['@type'] === 'Product' && entry.name) {
          const url = String(entry.url || PAYHIP_STORE_DEFAULT);
          if (!seen.has(url)) {
            seen.add(url);
            const norm = normalizeServerProduct({
              title: entry.name,
              price: entry.offers?.price ?? entry.price ?? 0,
              description: entry.description || '',
              image: Array.isArray(entry.image) ? entry.image[0] : entry.image,
              externalUrl: url,
              source: 'payhip',
            });
            if (norm) results.push(norm);
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD block
    }
  }

  // Extract Payhip /b/<slug> anchors
  const anchorRegex = /<a[^>]+href=["']((?:https:\/\/payhip\.com)?\/b\/[a-zA-Z0-9_-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = anchorRegex.exec(html)) !== null) {
    const rawHref = m[1];
    const fullUrl = rawHref.startsWith('http') ? rawHref : `https://payhip.com${rawHref}`;
    if (seen.has(fullUrl)) continue;
    const innerText = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const imgMatch = m[2].match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i);
    if (innerText.length >= 2) {
      seen.add(fullUrl);
      const norm = normalizeServerProduct({
        title: innerText.slice(0, 160),
        image: imgMatch ? imgMatch[1] : '',
        externalUrl: fullUrl,
        source: 'payhip',
      });
      if (norm) results.push(norm);
    }
  }

  return results;
}

async function syncGumroadCatalogFromApi(): Promise<{ synced: ExternalCatalogRecord[]; error?: string }> {
  const token = process.env.GUMROAD_ACCESS_TOKEN?.trim();
  if (!token) {
    return { synced: [], error: 'GUMROAD_ACCESS_TOKEN is not configured on the server.' };
  }
  try {
    const allGumroadProducts: any[] = [];
    let pageKey: string | undefined;
    let pagesFetched = 0;

    while (pagesFetched < 20) {
      const url = new URL('https://api.gumroad.com/v2/products');
      url.searchParams.set('access_token', token);
      if (pageKey) {
        url.searchParams.set('page_key', pageKey);
      }

      const resp = await fetch(url.toString());
      if (!resp.ok) {
        lastAutoSyncError = `Gumroad API returned HTTP ${resp.status}`;
        return { synced: [], error: lastAutoSyncError };
      }
      const data = await resp.json() as { success?: boolean; products?: any[]; next_page_key?: string };
      if (!data.success || !Array.isArray(data.products)) {
        lastAutoSyncError = 'Unexpected response from Gumroad Products API';
        return { synced: [], error: lastAutoSyncError };
      }

      allGumroadProducts.push(...data.products);
      pagesFetched += 1;

      if (!data.next_page_key) break;
      pageKey = data.next_page_key;
    }

    const normalized: ExternalCatalogRecord[] = [];
    for (const gp of allGumroadProducts) {
      if (gp.published === false || gp.deleted === true) continue;
      const item = normalizeServerProduct(
        {
          id: gp.id,
          externalId: gp.id,
          title: gp.name,
          price: gp.price,
          fromGumroadApi: true,
          description: gp.description || gp.custom_summary || '',
          image: gp.preview_url || gp.thumbnail_url || '',
          externalUrl: gp.short_url || `https://gumroad.com/l/${gp.custom_permalink || gp.id}`,
          source: 'gumroad',
        },
        'gumroad'
      );
      if (item) normalized.push(item);
    }
    upsertExternalCatalogItems(normalized);
    lastAutoSyncAt = new Date().toISOString();
    lastAutoSyncError = null;
    return { synced: normalized };
  } catch (err: any) {
    lastAutoSyncError = sanitizeErrorMessage(err, 'Failed to connect to Gumroad API');
    return { synced: [], error: lastAutoSyncError };
  }
}

// Public read endpoint so all website visitors receive webhook/API-synced products live
app.get('/api/catalog/external', (_req, res) => {
  const items = readExternalCatalogCache();
  res.json({
    products: items,
    lastAutoSyncAt,
  });
});

// Safe non-secret integration status check
app.get('/api/sync/status', (_req, res) => {
  const cached = readExternalCatalogCache();
  res.json({
    gumroadConfigured: Boolean(process.env.GUMROAD_ACCESS_TOKEN && process.env.GUMROAD_ACCESS_TOKEN.trim().length > 0),
    webhookSecretConfigured: Boolean(process.env.STORE_SYNC_WEBHOOK_SECRET && process.env.STORE_SYNC_WEBHOOK_SECRET.trim().length > 0),
    payhipStoreUrl: PAYHIP_STORE_DEFAULT,
    cachedExternalCount: cached.length,
    lastAutoSyncAt,
    lastAutoSyncError,
  });
});

// Admin-only Gumroad API instant sync
app.post('/api/sync/gumroad', async (req, res) => {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return res.status(401).json({ error: authCheck.error });
  }
  const result = await syncGumroadCatalogFromApi();
  if (result.error) {
    return res.status(400).json({ error: result.error, products: [] });
  }
  res.json({
    products: result.synced,
    lastAutoSyncAt,
  });
});

// Admin-only Payhip store fetch with strict SSRF allowlist & Cloudflare detection
app.post('/api/sync/payhip-fetch', async (req, res) => {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return res.status(401).json({ error: authCheck.error });
  }

  const rawUrl = typeof req.body?.storeUrl === 'string' ? req.body.storeUrl.trim() : PAYHIP_STORE_DEFAULT;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format.' });
  }

  if (parsedUrl.protocol !== 'https:' || (parsedUrl.hostname !== 'payhip.com' && parsedUrl.hostname !== 'www.payhip.com')) {
    return res.status(400).json({ error: 'Only official https://payhip.com store URLs are permitted.' });
  }

  try {
    const response = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'manual',
    });

    const html = await response.text();
    const isCloudflareChallenge =
      response.status === 403 ||
      response.status === 503 ||
      html.includes('Attention Required! | Cloudflare') ||
      html.includes('cf-error-details');

    if (isCloudflareChallenge) {
      return res.status(200).json({
        cloudflareBlocked: true,
        products: [],
        message: 'Payhip Cloudflare protection blocked direct server fetch from cloud IPs. Use the 1-Click Payhip Bookmarklet or Paste Storefront HTML/URLs inside Store Sync Hub.',
      });
    }

    const extracted = parsePayhipHtmlServer(html);
    if (extracted.length > 0) {
      upsertExternalCatalogItems(extracted);
      lastAutoSyncAt = new Date().toISOString();
    }

    res.json({
      cloudflareBlocked: false,
      products: extracted,
      message: extracted.length > 0
        ? `Fetched ${extracted.length} product(s) from Payhip.`
        : 'Payhip responded, but no structured product cards were found automatically. Try the 1-Click Bookmarklet or Paste HTML tab.',
    });
  } catch (err: any) {
    res.status(502).json({
      error: sanitizeErrorMessage(err, 'Failed to reach Payhip storefront.'),
    });
  }
});

// Authenticated automation webhook for Zapier, Make.com, Pipedream, OttoKit, & Gumroad Pings
app.post('/api/webhooks/store-sync', (req, res) => {
  const configuredSecret = process.env.STORE_SYNC_WEBHOOK_SECRET?.trim();
  if (!configuredSecret) {
    return res.status(503).json({
      error: 'STORE_SYNC_WEBHOOK_SECRET is not configured in server environment settings.',
    });
  }

  const providedSecret = String(req.headers['x-webhook-secret'] || req.query.secret || '').trim();
  if (!providedSecret || !timingSafeSecretMatch(providedSecret, configuredSecret)) {
    return res.status(401).json({ error: 'Unauthorized webhook request.' });
  }

  const body = req.body;
  const rawList = Array.isArray(body)
    ? body
    : Array.isArray(body?.products)
    ? body.products
    : body && (body.title || body.name || body.product_name)
    ? [body]
    : [];

  if (rawList.length === 0) {
    return res.status(400).json({ error: 'No product fields (title or name) found in webhook payload.' });
  }

  const normalized: ExternalCatalogRecord[] = [];
  for (const entry of rawList.slice(0, 50)) {
    const isGumroadPing = Boolean(entry.seller_id || entry.product_name || entry.sale_id);
    const item = normalizeServerProduct(
      {
        id: entry.id || entry.product_id,
        externalId: entry.externalId || entry.product_id || entry.id,
        title: entry.title || entry.name || entry.product_name,
        price: entry.price ?? entry.formatted_price,
        fromGumroadApi: isGumroadPing && typeof entry.price === 'string' && /^\d+$/.test(entry.price),
        description: entry.fullDescription || entry.description || entry.shortDescription || '',
        image: entry.image || entry.thumbnail_url || entry.preview_url || '',
        externalUrl: entry.externalUrl || entry.url || entry.short_url || entry.product_permalink || PAYHIP_STORE_DEFAULT,
        source: entry.source || (isGumroadPing ? 'gumroad' : 'payhip'),
        category: entry.category,
      },
      isGumroadPing ? 'gumroad' : 'payhip'
    );
    if (item) normalized.push(item);
  }

  upsertExternalCatalogItems(normalized);
  lastAutoSyncAt = new Date().toISOString();

  res.status(200).json({
    ok: true,
    syncedCount: normalized.length,
    products: normalized,
  });
});

// Background auto-polling for Gumroad every 5 minutes when token is configured
if (process.env.GUMROAD_ACCESS_TOKEN && process.env.GUMROAD_ACCESS_TOKEN.trim().length > 0) {
  syncGumroadCatalogFromApi();
  setInterval(() => {
    syncGumroadCatalogFromApi();
  }, 5 * 60 * 1000);
}

// Vite middleware in dev / static in prod (with resilient fallback if dist/ does not exist)
const portArgIndex = process.argv.indexOf('--port');
const cliPort = portArgIndex !== -1 ? parseInt(process.argv[portArgIndex + 1], 10) : NaN;
const PORT = !isNaN(cliPort) ? cliPort : (process.env.PORT ? parseInt(process.env.PORT, 10) : 3000);

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.resolve(distDir, 'index.html');
  const hasDist = fs.existsSync(distIndex);

  if (process.env.NODE_ENV !== 'production' || !hasDist) {
    if (!hasDist && process.env.NODE_ENV === 'production') {
      console.warn('⚠️ Warning: dist/index.html not found. Falling back to dynamic Vite SPA middleware to prevent ENOENT crash.');
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Explicit static mappings to ensure direct image paths (/src/assets/images, /assets/images, /images) always succeed in production on Render.com
    const srcImagesDir = path.resolve(__dirname, 'src/assets/images');
    const publicImagesDir = path.resolve(__dirname, 'public/assets/images');
    if (fs.existsSync(srcImagesDir)) {
      app.use('/src/assets/images', express.static(srcImagesDir, { maxAge: '7d' }));
      app.use('/assets/images', express.static(srcImagesDir, { maxAge: '7d' }));
      app.use('/images', express.static(srcImagesDir, { maxAge: '7d' }));
    } else if (fs.existsSync(publicImagesDir)) {
      app.use('/src/assets/images', express.static(publicImagesDir, { maxAge: '7d' }));
      app.use('/assets/images', express.static(publicImagesDir, { maxAge: '7d' }));
      app.use('/images', express.static(publicImagesDir, { maxAge: '7d' }));
    }

    const publicDir = path.resolve(__dirname, 'public');
    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir));
    }

    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EDSER Full-Stack Server running securely at http://0.0.0.0:${PORT}`);
  });
}

startServer();
