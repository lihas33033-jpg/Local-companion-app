import fs from 'fs';
import path from 'path';
import { prisma } from '../prisma';

// Helper to write a 1-second silent WAV file
function generateSilentWav(): Buffer {
  const sampleRate = 8000;
  const numChannels = 1;
  const bitsPerSample = 8;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = sampleRate * blockAlign; // 1 second of audio
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF identifier
  buffer.write('RIFF', 0);
  // file length minus 8 bytes
  buffer.writeUInt32LE(36 + dataSize, 4);
  // RIFF type
  buffer.write('WAVE', 8);
  // format chunk identifier
  buffer.write('fmt ', 12);
  // format chunk length
  buffer.writeUInt32LE(16, 16);
  // sample format (raw PCM)
  buffer.writeUInt16LE(1, 20);
  // channel count
  buffer.writeUInt16LE(numChannels, 22);
  // sample rate
  buffer.writeUInt32LE(sampleRate, 24);
  // byte rate
  buffer.writeUInt32LE(byteRate, 28);
  // block align
  buffer.writeUInt16LE(blockAlign, 32);
  // bits per sample
  buffer.writeUInt16LE(bitsPerSample, 34);
  // data chunk identifier
  buffer.write('data', 36);
  // data chunk length
  buffer.writeUInt32LE(dataSize, 40);

  // Fill data chunk with silent PCM values (8-bit PCM silence is 128)
  buffer.fill(128, 44);

  return buffer;
}

export async function generateVoiceAudio(
  jobId: string,
  text: string,
  voiceProfileId: string
): Promise<{ filePath: string }> {
  // Fetch System Configuration
  const config = await prisma.systemConfig.findFirst({
    where: { id: 'default' },
  });
  const mockMode = config ? config.mockMode : true;

  const publicDir = path.join(process.cwd(), 'public');
  const voiceDir = path.join(publicDir, 'generated', 'voice');

  // Ensure directories exist
  if (!fs.existsSync(voiceDir)) {
    fs.mkdirSync(voiceDir, { recursive: true });
  }

  const fileName = `${jobId}.wav`;
  const relativePath = `/generated/voice/${fileName}`;
  const absolutePath = path.join(voiceDir, fileName);

  if (mockMode) {
    // Generate and write silent WAV file to disk
    const wavBuffer = generateSilentWav();
    fs.writeFileSync(absolutePath, wavBuffer);
    
    // Simulate generation delay
    await new Promise((resolve) => setTimeout(resolve, 800));

    return { filePath: relativePath };
  }

  // Live Mode: Connect to local TTS (Chatterbox / Kokoro)
  const ttsUrl = config?.ttsUrl || 'http://localhost:8000';

  try {
    const response = await fetch(`${ttsUrl}/api/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text,
        voice: voiceProfileId, // Emma, James, Sora, etc.
      }),
    });

    if (!response.ok) {
      throw new Error(`TTS service returned status ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(absolutePath, buffer);

    return { filePath: relativePath };
  } catch (error) {
    console.error('TTS service failed, writing fallback silent WAV:', error);
    // Fallback to silent WAV in case of connection failure
    const wavBuffer = generateSilentWav();
    fs.writeFileSync(absolutePath, wavBuffer);
    return { filePath: relativePath };
  }
}
