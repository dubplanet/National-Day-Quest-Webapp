import { Holiday } from '../types';

export async function generateHolidayDetails(name: string, date: string): Promise<Partial<Holiday>> {
  const apiKey = (process.env.DEEPSEEK_API_KEY || '').trim();
  const baseUrl = (process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com/v1').trim();

  if (!apiKey) {
    throw new Error('DeepSeek API Key is not configured. Please add it to your .env file.');
  }

  const systemPrompt = `You are a helpful assistant that generates detailed holiday metadata in JSON format for the National Day Quest application.
You must return a raw JSON object and nothing else. Do not wrap it in markdown code blocks like \`\`\`json.
Make sure the JSON conforms strictly to the following schema:
{
  "description": "A detailed, engaging, and historically accurate description of why this day matters, up to date for 2026/future. 2-3 sentences.",
  "categories": ["CategoryName1", "CategoryName2"],
  "emoji": "🎈",
  "themeGradient": "sunset",
  "isFoodDeal": false,
  "isRetailDeal": false,
  "isFreeEvent": false,
  "isKidFriendly": false,
  "history": "## Historical Significance of [Holiday Name]\\n\\n[Provide 1-2 paragraphs detailing the actual historical origins, when it started, who founded it, and why it was created. Make sure it is specific, real, and historically accurate for this holiday.]\\n\\n## Evolution and Modern Commemoration\\n\\n[Provide 1 paragraph detailing how it is celebrated today, and the social media or community activities involved.]\\n\\n## Facts & General Observations\\n\\n- [Fact 1 about the holiday]\\n- [Fact 2 about the holiday]\\n- [Fact 3 about the holiday]",
  "fact": "A single, short, and surprising fun fact about this holiday.",
  "deals": [
    {
      "store": "Brand name",
      "offer": "Detailed offer description",
      "code": "PROMO10" or "No code needed",
      "type": "online"
    }
  ]
}

Available gradients are: "sunset" | "emerald" | "rose" | "steel" | "amber" | "indigo".
Deals are optional. Only include deals if there are real or highly probable traditional promotional discounts associated with this day (e.g. food deals on food days).
For deal types, you must use one of: "online" | "in-store" | "app-only".
Make sure the "history" and "fact" fields are completely real, specific to this holiday, and do NOT contain generic boilerplate or placeholder text.`;

  const userPrompt = `The holiday name is: "${name}".
The date of observation is: "${date}".
Please generate up-to-date and accurate information for this holiday.`;

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ],
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`DeepSeek API error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    let content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Invalid or empty response from DeepSeek API.');
    }

    // Clean up potential markdown formatting in case the response_format wasn't respected
    content = content.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();

    const parsed = JSON.parse(content);
    return {
      name,
      date,
      description: parsed.description || '',
      categories: parsed.categories || ['General'],
      emoji: parsed.emoji || '🎉',
      themeGradient: parsed.themeGradient || 'steel',
      isFoodDeal: !!parsed.isFoodDeal,
      isRetailDeal: !!parsed.isRetailDeal,
      isFreeEvent: !!parsed.isFreeEvent,
      isKidFriendly: !!parsed.isKidFriendly,
      history: parsed.history || '',
      fact: parsed.fact || '',
      deals: Array.isArray(parsed.deals) ? parsed.deals.map((deal: any) => ({
        store: deal.store || '',
        offer: deal.offer || '',
        code: deal.code || 'No code needed',
        type: ['online', 'in-store', 'app-only'].includes(deal.type) ? deal.type : 'online'
      })) : []
    };
  } catch (err: any) {
    console.error('Failed to generate holiday details with DeepSeek:', err);
    throw err;
  }
}
