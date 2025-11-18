import express from 'express';
import cors from 'cors';
import prisma from './prisma.ts';
import { load } from 'cheerio';
import sharp from 'sharp';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Helper function to resolve relative URLs
function resolveUrl(base, relative) {
  try {
    return new URL(relative, base).href;
  } catch (error) {
    return null;
  }
}

// Image analysis function
async function analyzeImages(pageUrl) {
  try {
    // Fetch the webpage
    const response = await fetch(pageUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch page: ${response.statusText}`);
    }

    const html = await response.text();
    const $ = load(html);

    // Extract all non-svg img elements
    const imgElements = $('img:not([src$=".svg"])');
    const imageData = [];

    // Create temp directory for downloads
    const tempDir = path.join(__dirname, '..', 'temp', crypto.randomUUID());
    await fs.mkdir(tempDir, { recursive: true });

    // Process each image
    for (let i = 0; i < imgElements.length; i++) {
      const img = imgElements[i];
      const src = $(img).attr('src');

      if (!src) continue;

      // Resolve relative URLs
      const imageUrl = resolveUrl(pageUrl, src);
      if (!imageUrl) continue;

      try {
        // Download the image
        const imageResponse = await fetch(imageUrl);
        if (!imageResponse.ok) continue;

        const arrayBuffer = await imageResponse.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // Get image metadata using sharp
        const image = sharp(buffer);
        const metadata = await image.metadata();


        // Generate filenames
        const ext = path.extname(new URL(imageUrl).pathname) || '.jpg';
        const filename = `image-${i}${ext}`;
        const thumbnailFilename = `thumb-${i}${ext}`;

        const imagePath = path.join(tempDir, filename);
        const thumbnailPath = path.join(tempDir, thumbnailFilename);

        // Save original image
        await fs.writeFile(imagePath, buffer);

        // Create thumbnail (max 200px width, maintain aspect ratio)
        await sharp(buffer)
          .resize(200, null, {
            fit: 'inside',
            withoutEnlargement: true
          })
          .toFile(thumbnailPath);

        // Get thumbnail metadata
        const thumbnailMetadata = await sharp(thumbnailPath).metadata();

        // Add to results
        imageData.push({
          url: imageUrl,
          width: metadata.width,
          height: metadata.height,
          filesize: buffer.length,
          format: metadata.format,
          thumbnail: {
            path: thumbnailPath,
            width: thumbnailMetadata.width,
            height: thumbnailMetadata.height,
            filesize: thumbnailMetadata.size
          },
          originalPath: imagePath
        });
      } catch (imgError) {
        console.error(`Error processing image ${imageUrl}:`, imgError.message);
        // Continue with next image
      }
    }

    return {
      success: true,
      pageUrl,
      imageCount: imageData.length,
      images: imageData,
      tempDir
    };

  } catch (error) {
    console.error('Error analyzing images:', error);
    throw error;
  }
}

// Users (from prisma)
app.get('/users', async (req, res) => {
  const users = await prisma.user.findMany();
  res.json(users);
});

// Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running!' });
});

app.get('/api/data', (req, res) => {
  res.json({
    message: 'Dejankify backend says "6-7"!',
    timestamp: new Date().toISOString(),
    data: [
      { id: 1, name: 'Item 1' },
      { id: 2, name: 'Item 2' },
      { id: 3, name: 'Item 3' }
    ]
  });
});

app.post('/api/echo', (req, res) => {
  res.json({
    message: 'Echo endpoint',
    received: req.body
  });
});

// Image analysis endpoint
app.post('/api/analyze-images', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({
        success: false,
        error: 'URL is required in request body'
      });
    }

    // Validate URL format
    try {
      new URL(url);
    } catch (error) {
      return res.status(400).json({
        success: false,
        error: 'Invalid URL format'
      });
    }

    // Analyze images from the page
    const result = await analyzeImages(url);

    res.json(result);

  } catch (error) {
    console.error('Error in /api/analyze-images:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to analyze images'
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Backend server running on http://localhost:${PORT}`);
});
