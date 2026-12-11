// One definition per tool input: Zod checks the arguments at run time and the same schema is published to the agent as
// JSON Schema. Unknown keys are refused.
import { z } from 'zod';

const reelId = z.string().regex(/^reel-\d{3}$/, 'reelId looks like "reel-001"');

export const ReelInput = z.strictObject({ reelId });

export const AppealInput = z.strictObject({
  reelId,
  statement: z.string().trim().min(10, 'The statement needs at least 10 characters.').max(500),
  claimed: z
    .strictObject({ fps: z.number().optional(), verticalRecoilDeg: z.number().optional(), syncOffsetMs: z.number().optional() })
    .optional()
});

export function parseInput(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const reason = result.error.issues.map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`).join('; ');
  throw new Error(`Invalid arguments. ${reason}`);
}

export const toInputSchema = (schema) => {
  const { $schema, ...json } = z.toJSONSchema(schema, { io: 'input' });
  return json;
};
