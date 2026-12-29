require('dotenv').config();

async function test() {
  try {
    const response = await fetch(
      process.env.AI_BASE_URL + '/chat/completions',
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.FREELLMAPI_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: process.env.AI_MODEL,
          messages: [
            { role: 'user', content: 'Reply with only: AI CONNECTED' }
          ]
        })
      }
    );

    const data = await response.json();
    console.log('HTTP Status:', response.status);
    console.log('AI Reply:', data.choices?.[0]?.message?.content || data.error?.message || 'No reply');
  } catch (error) {
    console.log('Connection error:', error.message);
  }
}

test();
