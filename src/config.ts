import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1, "Missing TELEGRAM_BOT_TOKEN"),
  GEMINI_API_KEY: z.string().min(1, "Missing GEMINI_API_KEY"),
  GOOGLE_CLIENT_ID: z.string().min(1, "Missing GOOGLE_CLIENT_ID"),
  GOOGLE_CLIENT_SECRET: z.string().min(1, "Missing GOOGLE_CLIENT_SECRET"),
  GOOGLE_REDIRECT_URI: z.string().url("Invalid GOOGLE_REDIRECT_URI"),
  GOOGLE_TOKENS_PATH: z.string().default('./credentials/tokens.json'),
  ALLOWED_USER_IDS: z.string().transform((val) => val.split(',').map((id) => Number(id.trim()))),
});

export const config = envSchema.parse(process.env);
