import { google } from 'googleapis';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import fs from 'node:fs/promises';
import http from 'node:http';
import { URL } from 'node:url';
import path from 'node:path';

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/documents.readonly',
];

const oauth2Client = new google.auth.OAuth2(
  config.GOOGLE_CLIENT_ID,
  config.GOOGLE_CLIENT_SECRET,
  config.GOOGLE_REDIRECT_URI
);

// Set listener to automatically save new tokens when they are refreshed
oauth2Client.on('tokens', async (newTokens) => {
  try {
    logger.info('Tokens refreshed. Saving to file...');
    let currentTokens = {};
    try {
      const tokensFile = await fs.readFile(config.GOOGLE_TOKENS_PATH, 'utf-8');
      currentTokens = JSON.parse(tokensFile);
    } catch (e) {
      // Ignore if file doesn't exist
    }
    await fs.writeFile(
      config.GOOGLE_TOKENS_PATH, 
      JSON.stringify({ ...currentTokens, ...newTokens }, null, 2)
    );
  } catch (err) {
    logger.error('Failed to save refreshed tokens', err);
  }
});

async function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
}

export async function getAuthClient() {
  try {
    const tokens = await fs.readFile(config.GOOGLE_TOKENS_PATH, 'utf-8');
    const parsedTokens = JSON.parse(tokens);
    oauth2Client.setCredentials(parsedTokens);
    return oauth2Client;
  } catch (err) {
    logger.info('No valid tokens found. Starting OAuth flow...');
    return await authorize();
  }
}

async function authorize(): Promise<typeof oauth2Client> {
  return new Promise((resolve, reject) => {
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: SCOPES,
      prompt: 'consent', // Force to get refresh token
    });

    logger.info(`\n\n======================================================`);
    logger.info(`Please authorize this app by visiting this url:`);
    logger.info(authUrl);
    logger.info(`======================================================\n\n`);

    const server = http.createServer(async (req, res) => {
      try {
        if (req.url && req.url.startsWith('/oauth2callback')) {
          const url = new URL(req.url, `http://localhost:3000`);
          const code = url.searchParams.get('code');
          
          if (!code) {
            res.end('Auth failed! No code provided.');
            return;
          }

          res.end('Authentication successful! You can close this tab.');
          server.close();

          const { tokens } = await oauth2Client.getToken(code);
          oauth2Client.setCredentials(tokens);
          
          await ensureDir(config.GOOGLE_TOKENS_PATH);
          await fs.writeFile(config.GOOGLE_TOKENS_PATH, JSON.stringify(tokens, null, 2));
          
          logger.info('Tokens saved successfully!');
          resolve(oauth2Client);
        }
      } catch (e) {
        logger.error('Error during token exchange', e);
        reject(e);
      }
    }).listen(3000, () => {
      logger.info('Listening on http://localhost:3000/oauth2callback ...');
    });
  });
}

// Allow running this script directly to authenticate
if (process.argv[1] && process.argv[1].includes('google-auth.ts')) {
  getAuthClient().then(() => {
    logger.info('Authentication complete. You can now run the main application.');
    process.exit(0);
  }).catch(e => {
    logger.error('Authentication failed:', e);
    process.exit(1);
  });
}
