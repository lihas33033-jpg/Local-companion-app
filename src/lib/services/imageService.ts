import fs from 'fs';
import path from 'path';
import { prisma } from '../prisma';

// Helper to generate a beautiful stylized SVG representing the avatar and prompt
function generateMockSvg(avatarName: string, stylePreset: string, prompt: string): string {
  // Select color palettes based on style preset
  let gradientStart = '#1e1b4b'; // indigo-950
  let gradientEnd = '#311042';   // dark purple
  let accentColor = '#818cf8';   // indigo-400
  let detailsColor = '#ec4899';  // pink-500
  let symbol = '✨';

  if (stylePreset === 'anime') {
    gradientStart = '#111827'; // gray-900
    gradientEnd = '#4c0519';   // rose-950
    accentColor = '#fda4af';   // rose-300
    detailsColor = '#06b6d4';  // cyan-500
    symbol = '⚡';
  } else if (stylePreset === 'cinematic') {
    gradientStart = '#022c22'; // emerald-950
    gradientEnd = '#0c0a09';   // stone-950
    accentColor = '#34d399';   // emerald-400
    detailsColor = '#f59e0b';  // amber-500
    symbol = '☄️';
  }

  // Clean prompt for XML display
  const safePrompt = prompt
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .substring(0, 70) + (prompt.length > 70 ? '...' : '');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${gradientStart}" />
        <stop offset="100%" stop-color="${gradientEnd}" />
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="40%" r="50%">
        <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.3" />
        <stop offset="100%" stop-color="${gradientStart}" stop-opacity="0" />
      </radialGradient>
      <clipPath id="circleClip">
        <circle cx="400" cy="350" r="180" />
      </clipPath>
    </defs>

    <!-- Background -->
    <rect width="800" height="800" fill="url(#bgGrad)" />
    <rect width="800" height="800" fill="url(#glow)" />

    <!-- Abstract grid / geometry -->
    <g opacity="0.15">
      <circle cx="400" cy="350" r="300" fill="none" stroke="${accentColor}" stroke-width="1" />
      <circle cx="400" cy="350" r="250" fill="none" stroke="${accentColor}" stroke-dasharray="10 15" stroke-width="2" />
      <line x1="100" y1="350" x2="700" y2="350" stroke="${accentColor}" stroke-width="1" />
      <line x1="400" y1="50" x2="400" y2="650" stroke="${accentColor}" stroke-width="1" />
    </g>

    <!-- Avatar Centerpiece Frame -->
    <circle cx="400" cy="350" r="185" fill="none" stroke="${accentColor}" stroke-width="4" />
    <circle cx="400" cy="350" r="195" fill="none" stroke="${detailsColor}" stroke-width="1" stroke-dasharray="5 5" />

    <!-- Avatar Image Mock (Generative Art) -->
    <g clip-path="url(#circleClip)">
      <rect x="200" y="150" width="400" height="400" fill="${gradientStart}" />
      <!-- Starry dots or energy waves -->
      <circle cx="300" cy="250" r="40" fill="${detailsColor}" opacity="0.3" filter="blur(10px)" />
      <circle cx="500" cy="450" r="60" fill="${accentColor}" opacity="0.4" filter="blur(20px)" />
      <!-- Big central icon/emoji representing style -->
      <text x="400" y="410" font-size="120" text-anchor="middle" dominant-baseline="middle" filter="drop-shadow(0 10px 15px rgba(0,0,0,0.5))">
        ${symbol}
      </text>
    </g>

    <!-- Text labels -->
    <text x="400" y="610" font-family="'Inter', -apple-system, sans-serif" font-size="28" font-weight="bold" fill="#ffffff" text-anchor="middle">
      ${avatarName.toUpperCase()}
    </text>
    <text x="400" y="650" font-family="'Inter', -apple-system, sans-serif" font-size="18" fill="${accentColor}" font-weight="600" letter-spacing="2" text-anchor="middle">
      STYLE: ${stylePreset.toUpperCase()}
    </text>

    <!-- Prompt Box -->
    <rect x="80" y="690" width="640" height="70" rx="10" fill="#000000" fill-opacity="0.5" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1" />
    <text x="400" y="730" font-family="'Inter', -apple-system, sans-serif" font-size="16" font-style="italic" fill="#e2e8f0" text-anchor="middle" dominant-baseline="middle">
      &ldquo;${safePrompt}&rdquo;
    </text>
  </svg>`;
}

export async function generateAvatarImage(
  jobId: string,
  avatarName: string,
  stylePreset: string,
  prompt: string,
  negativePrompt?: string
): Promise<{ filePath: string }> {
  // Fetch System Configuration
  const config = await prisma.systemConfig.findFirst({
    where: { id: 'default' },
  });
  const mockMode = config ? config.mockMode : true;

  const publicDir = path.join(process.cwd(), 'public');
  const imageDir = path.join(publicDir, 'generated', 'images');

  // Ensure directories exist
  if (!fs.existsSync(imageDir)) {
    fs.mkdirSync(imageDir, { recursive: true });
  }

  if (mockMode) {
    const fileName = `${jobId}.svg`;
    const relativePath = `/generated/images/${fileName}`;
    const absolutePath = path.join(imageDir, fileName);

    const svgContent = generateMockSvg(avatarName, stylePreset, prompt);
    fs.writeFileSync(absolutePath, svgContent);

    // Simulate generation delay
    await new Promise((resolve) => setTimeout(resolve, 2500));

    return { filePath: relativePath };
  }

  // Live Mode: Connect to local Stable Diffusion API (Forge)
  const imageUrl = config?.imageUrl || 'http://localhost:7860';
  const fileName = `${jobId}.png`;
  const relativePath = `/generated/images/${fileName}`;
  const absolutePath = path.join(imageDir, fileName);

  try {
    const response = await fetch(`${imageUrl}/sdapi/v1/txt2img`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: `${prompt}, high quality, detailed, ${stylePreset} style`,
        negative_prompt: negativePrompt || 'low quality, blurry, text, logo',
        steps: 20,
        width: 512,
        height: 512,
        batch_size: 1,
      }),
    });

    if (!response.ok) {
      throw new Error(`Stable Diffusion returned status ${response.status}`);
    }

    const data = await response.json();
    const base64Image = data.images?.[0];
    if (!base64Image) {
      throw new Error('No image data returned from Stable Diffusion');
    }

    const buffer = Buffer.from(base64Image, 'base64');
    fs.writeFileSync(absolutePath, buffer);

    return { filePath: relativePath };
  } catch (error) {
    console.error('Stable Diffusion failed, writing fallback SVG:', error);
    // Fallback to SVG in case of connection failure
    const fallbackFileName = `${jobId}.svg`;
    const fallbackRelativePath = `/generated/images/${fallbackFileName}`;
    const fallbackAbsolutePath = path.join(imageDir, fallbackFileName);

    const svgContent = generateMockSvg(avatarName, stylePreset, `[Fallback] ${prompt}`);
    fs.writeFileSync(fallbackAbsolutePath, svgContent);

    return { filePath: fallbackRelativePath };
  }
}
