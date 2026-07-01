import { prisma } from '../prisma';

interface ChatHistoryMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export async function generateChatResponse(
  avatarId: string,
  userMessage: string,
  history: ChatHistoryMessage[]
): Promise<{ text: string; modelName: string }> {
  // Fetch Avatar Details
  const avatar = await prisma.avatar.findUnique({
    where: { id: avatarId },
  });
  if (!avatar) {
    throw new Error('Avatar not found');
  }

  // Fetch System Configuration
  const config = await prisma.systemConfig.findFirst({
    where: { id: 'default' },
  });
  const mockMode = config ? config.mockMode : true;

  if (mockMode) {
    // Simulate natural thinking delay
    await new Promise((resolve) => setTimeout(resolve, 1000 + Math.random() * 1500));

    // Dynamic mock response based on avatar slug
    let responseText = '';
    const lowerMsg = userMessage.toLowerCase();

    if (avatar.slug === 'elara') {
      if (lowerMsg.includes('hello') || lowerMsg.includes('hi')) {
        responseText = `Greetings, traveler. I was just watching the dreams drift by. What mysteries shall we wander through today?`;
      } else if (lowerMsg.includes('help') || lowerMsg.includes('write')) {
        responseText = `Ah, a creative spark. Let us weave a dream together. Tell me, does your story take place under a silver moon, or in the deep silence of the stars?`;
      } else {
        responseText = `I hear the quiet echo in your words. "${userMessage}" opens a doorway to reflection. Tell me more, what does that bring to your mind?`;
      }
    } else if (avatar.slug === 'kaelen') {
      if (lowerMsg.includes('hello') || lowerMsg.includes('hi')) {
        responseText = `Hey there! Welcome aboard. Just finished dialing in the hyperdrive. Where are we heading next?`;
      } else if (lowerMsg.includes('flirt') || lowerMsg.includes('like') || lowerMsg.includes('beautiful')) {
        responseText = `Well, aren't you a sight for sore eyes? Navigation charts didn't warn me I'd run into someone so captivating today.`;
      } else {
        responseText = `Ha! I like your style. "${userMessage}" sounds like a challenge, and you know I never back down from a good adventure. What's the plan?`;
      }
    } else if (avatar.slug === 'sora') {
      if (lowerMsg.includes('hello') || lowerMsg.includes('hi')) {
        responseText = `Yay! Hello! Sora here! 🚀 Just compiles my latest code block. What cool things are we building or talking about today?`;
      } else if (lowerMsg.includes('code') || lowerMsg.includes('game') || lowerMsg.includes('tech')) {
        responseText = `Omg, coding! I love optimizing loops and designing neon UI screens. We should totally build a cyber-deck interface together!`;
      } else {
        responseText = `Whoa, that's super interesting! *click-clack* writing that down in my digital logs. Let's dig deeper into "${userMessage}"!`;
      }
    } else {
      responseText = `I am ${avatar.name}. I hear you clearly. Tell me more about: "${userMessage}".`;
    }

    return {
      text: responseText,
      modelName: 'Mock-Engine-v1.0',
    };
  }

  // Live Mode: Connect to local Ollama
  const ollamaUrl = config?.ollamaUrl || 'http://localhost:11434';
  const ollamaModel = config?.ollamaModel || 'llama3';

  // Build the system prompt
  const systemPrompt = `${avatar.personaPrompt}\n\nYour tone profile is: ${avatar.toneProfile}\nYour bio: ${avatar.bio}\n\nKeep your responses in character and do not mention being an AI or a language model unless it fits your character.`;

  // Format messages for Ollama API
  const formattedMessages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: userMessage },
  ];

  try {
    const response = await fetch(`${ollamaUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: ollamaModel,
        messages: formattedMessages,
        stream: false,
      }),
    });

    if (!response.ok) {
      throw new Error(`Ollama returned status ${response.status}`);
    }

    const data = await response.json();
    return {
      text: data.message?.content || 'I apologize, but my inference engine returned an empty response.',
      modelName: `Ollama/${ollamaModel}`,
    };
  } catch (error) {
    console.error('Ollama connection failed:', error);
    // Graceful fallback: return mock response but flag the failure in console
    return {
      text: `[Fallback Mode - LLM Connection Error]: I am trying to connect to my local engine, but it seems offline. Let's chat anyway! ${avatar.name}: I hear you.`,
      modelName: `Offline Fallback`,
    };
  }
}
