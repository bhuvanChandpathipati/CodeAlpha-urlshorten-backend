const express = require('express');
const Database = require('better-sqlite3');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse JSON payloads
app.use(express.json());

// Initialize SQLite database (creates a file named database.db)
const db = new Database('database.db');

// Create the mappings table if it doesn't exist
db.prepare(`
  CREATE TABLE IF NOT EXISTS urls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    short_code TEXT UNIQUE NOT NULL,
    long_url TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`).run();

/**
 * Helper function to generate a random 6-character short code
 */
function generateShortCode() {
  return crypto.randomBytes(3).toString('hex'); // Generates a 6-character hex string (e.g., 'a1b2c3')
}

// ==========================================
// 1. API Endpoint: Create Short URL
// ==========================================
app.post('/api/shorten', (req, res) => {
  const { longUrl } = req.body;

  if (!longUrl) {
    return res.status(400).json({ error: 'longUrl is required in the request body.' });
  }

  // Simple URL validation regex
  const urlRegex = /^(https?:\/\/[^\s$.?#].[^\s]*)$/i;
  if (!urlRegex.test(longUrl)) {
    return res.status(400).json({ error: 'Invalid URL format. Include http:// or https://' });
  }

  try {
    // Check if the long URL already has a short code to prevent duplicates
    const existing = db.prepare('SELECT short_code FROM urls WHERE long_url = ?').get(longUrl);
    
    if (existing) {
      return res.status(200).json({
        shortCode: existing.short_code,
        shortUrl: `http://localhost:${PORT}/${existing.short_code}`
      });
    }

    // Generate a unique short code
    let shortCode = generateShortCode();
    
    // Collision safety check: ensure the code isn't already taken
    let codeExists = db.prepare('SELECT 1 FROM urls WHERE short_code = ?').get(shortCode);
    while (codeExists) {
      shortCode = generateShortCode();
      codeExists = db.prepare('SELECT 1 FROM urls WHERE short_code = ?').get(shortCode);
    }

    // Insert into database
    const insert = db.prepare('INSERT INTO urls (short_code, long_url) VALUES (?, ?)');
    insert.run(shortCode, longUrl);

    return res.status(201).json({
      shortCode,
      shortUrl: `http://localhost:${PORT}/${shortCode}`
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// ==========================================
// 2. Redirect Endpoint: Resolve Short URL
// ==========================================
app.get('/:shortCode', (req, res) => {
  const { shortCode } = req.params;

  try {
    // Look up the short code in the database
    const row = db.prepare('SELECT long_url FROM urls WHERE short_code = ?').get(shortCode);

    if (!row) {
      return res.status(404).send('<h1>404 Link Not Found</h1><p>The short code provided does not exist.</p>');
    }

    // Perform a 302 Found redirect to the original long URL
    return res.redirect(302, row.long_url);

  } catch (error) {
    console.error(error);
    return res.status(500).send('Internal server error.');
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 URL Shortener server is running at http://localhost:${PORT}`);
});