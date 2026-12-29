const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();

app.use(cors());
app.use(express.json({limit:'1mb'}));
app.use(express.static('public'));

app.get('/api/status', (req,res) => {
  res.json({status:'running', aiConfigured:!!process.env.FREELLMAPI_KEY});
});

app.post('/api/chat', async (req,res) => {
  try {
    const prompt = req.body.prompt;

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({error:'Please enter a prompt'});
    }

    if (prompt.length > 5000) {
      return res.status(400).json({error:'Prompt is too long'});
    }

    const response = await fetch(
      process.env.AI_BASE_URL + '/chat/completions',
      {
        method:'POST',
        headers:{
          'Authorization':'Bearer ' + process.env.FREELLMAPI_KEY,
          'Content-Type':'application/json'
        },
        body:JSON.stringify({
          model:process.env.AI_MODEL,
          messages:[
            {role:'system',content:'You are an expert social media content assistant. Give practical Instagram and Facebook content ideas, reel scripts and captions. Never guarantee viral views.'},
            {role:'user',content:prompt}
          ]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error:data.error?.message || 'AI request failed'
      });
    }

    res.json({
      reply:data.choices?.[0]?.message?.content || 'No response from AI'
    });

  } catch (error) {
    console.error('AI request failed:',error.message);
    res.status(500).json({error:'AI connection failed'});
  }
});


app.post('/api/research', async (req,res) => {
  try {
    const query = req.body.query;
    if (!query || typeof query !== 'string' || !query.trim())
      return res.status(400).json({error:'Please enter a research topic'});
    if (query.length > 300)
      return res.status(400).json({error:'Research topic is too long'});

    const headers = {
      'Authorization':'Bearer ' + process.env.FREELLMAPI_KEY,
      'Content-Type':'application/json'
    };

    const sr = await fetch(process.env.AI_BASE_URL + '/search', {
      method:'POST', headers,
      body:JSON.stringify({query:query.trim(),max_results:5,topic:'general',include_answer:true})
    });
    const sd = await sr.json();
    if (!sr.ok) return res.status(sr.status).json({error:sd.error?.message || 'Web search failed'});

    const sources = (sd.results || []).map(x => ({
      title:x.title || 'Untitled source',
      url:x.url || '',
      content:(x.content || '').slice(0,1800)
    }));

    const prompt = `Research topic: ${query}
Search summary: ${sd.answer || 'No summary'}
Sources: ${JSON.stringify(sources)}

Act as a strict trend research analyst for an Indian Instagram and Facebook page focused on original 2D animated storytelling and entertainment.

RULES:
1. First assess whether the sources provide recent evidence. Do not call something a current trend just because an old article mentions it.
2. Mention source dates only when actually provided. If dates are missing, clearly say "Date not available".
3. Separate verified source facts from your own creative guesses. Never invent statistics, trend rankings, view counts or engagement data.
4. Do not promise viral reach or 1 million views.
5. Suggest original characters and original story concepts only. Do not use copyrighted cartoon characters, movie characters, or copied scenes.
6. If evidence is weak or outdated, say so honestly instead of pretending the topic is trending.

OUTPUT IN CLEAR HINGLISH:
A. Research quality: Strong, Medium, or Weak, with a short reason.
B. Give 5 original 20-second Reel concepts for an Indian audience.
C. For each concept include:
- Topic and one-line story
- First 2-second opening hook
- 20-second story structure
- Why viewers might watch or share it (label this as a hypothesis)
- Scores out of 10: Hook, Story, Retention, Shareability
- Total score out of 40
- Evidence status: Verified trend, weak evidence, or creative idea
D. Rank the ideas by total score.
E. Pick only one best idea to test first and explain why.
Be honest, practical and specific. Do not fabricate source dates or evidence.`;

    const ar = await fetch(process.env.AI_BASE_URL + '/chat/completions', {
      method:'POST', headers,
      body:JSON.stringify({
        model:process.env.AI_MODEL,
        messages:[
          {role:'system',content:'You are a careful social media research analyst. Never guarantee viral views.'},
          {role:'user',content:prompt}
        ]
      })
    });
    let analysis = '';

    try {
      const ad = await ar.json();
      if (ar.ok) {
        analysis = ad.choices?.[0]?.message?.content || '';
      } else {
        console.error('Research AI unavailable:', ad.error?.message || ar.status);
      }
    } catch (e) {
      console.error('Research AI response error:', e.message);
    }

    if (!analysis) {
      analysis = `AI analysis is temporarily unavailable. Here are your public search results for: ${query.trim()}\n\n` +
        (sources.length
          ? sources.map((x, i) => `${i + 1}. ${x.title}\n${x.content}`).join('\n\n')
          : 'No search results were returned. Try another query.');
    }

    res.json({
      query:sd.query || query.trim(),
      provider:sd.provider,
      analysis,
      aiAnalysisAvailable: Boolean(analysis && !analysis.startsWith('AI analysis is temporarily unavailable')),
      sources
    });
  } catch (error) {
    console.error('Research failed:',error.message);
    res.status(500).json({error:'Research request failed'});
  }
});


// POST: 2D/3D Video generation start karein
app.post("/api/generate-video", async (req, res) => {
  try {
    const { prompt, style = "3d" } = req.body;
    if (!prompt) return res.status(400).json({ error: "Prompt required hai" });

    const token = process.env.REPLICATE_API_TOKEN;
    if (!token) {
      return res.status(500).json({ error: "REPLICATE_API_TOKEN Render Environment mein set nahi hai." });
    }

    const styleModifiers = {
      "2d": "2D cartoon animation, vibrant flat colors, clean line art, smooth motion, ",
      "3d": "3D Pixar-style CGI animation, soft cinematic lighting, expressive characters, detailed textures, ",
      "anime": "High-quality anime animation, dynamic framing, vivid colors, ",
      "realistic": "Cinematic photorealistic video, natural lighting, smooth camera motion, "
    };
    const finalPrompt = (styleModifiers[style] || "") + prompt;

    const response = await fetch("https://api.replicate.com/v1/models/minimax/video-01/predictions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        input: { prompt: finalPrompt, prompt_optimizer: true }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.detail || "Video start karne mein error aaya" });
    }
    res.json({ id: data.id, status: data.status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET: Video status check karein (polling)
app.get("/api/video-status/:id", async (req, res) => {
  try {
    const token = process.env.REPLICATE_API_TOKEN;
    const response = await fetch("https://api.replicate.com/v1/predictions/" + req.params.id, {
      headers: { "Authorization": "Bearer " + token }
    });
    const data = await response.json();
    res.json({ status: data.status, output: data.output, error: data.error });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 4000;

app.listen(PORT,'0.0.0.0',() => {
  console.log('Social AI Manager running at http://localhost:' + PORT);
});
