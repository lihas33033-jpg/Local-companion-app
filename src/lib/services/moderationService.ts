import { prisma } from '../prisma';

// Simple list of restricted words for the prototype
const BANNED_PATTERNS = [
  // Minor-coded language
  /\bchild\b/i, /\bchildren\b/i, /\bminor\b/i, /\bunderage\b/i, /\bteenager\b/i, /\bteen\b/i, /\btoddler\b/i, /\bbaby\b/i, /\bschoolgirl\b/i, /\bschoolboy\b/i,
  // Real-person likenesses / public figures (examples)
  /\bpresident\b/i, /\bpolitician\b/i, /\btrump\b/i, /\bbiden\b/i, /\bobama\b/i, /\bcelebrity\b/i, /\belon musk\b/i, /\btaylor swift\b/i
];

export interface ModerationResult {
  flagged: boolean;
  reason?: string;
}

export async function moderatePrompt(
  prompt: string,
  userId: string | null = null
): Promise<ModerationResult> {
  const trimmedPrompt = prompt.trim();

  for (const pattern of BANNED_PATTERNS) {
    if (pattern.test(trimmedPrompt)) {
      const match = trimmedPrompt.match(pattern)?.[0] || 'Restricted term';
      const reason = `Policy violation: Prompt contains restricted term/pattern matching "${match}".`;

      // Log moderation event in database
      await prisma.moderationEvent.create({
        data: {
          userId,
          eventType: 'POLICY_VIOLATION',
          inputContent: trimmedPrompt,
          details: reason,
        },
      });

      return {
        flagged: true,
        reason,
      };
    }
  }

  return { flagged: false };
}
