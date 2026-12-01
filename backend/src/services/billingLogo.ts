import sharp from 'sharp';

const maxLogoBytes = 1024 * 1024;
const logoDataUrl = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

export async function normalizeBillingLogo(logo: unknown): Promise<Buffer> {
  const invalidLogo = new Error('Upload a valid PNG or JPEG logo up to 1 MB.');
  if (typeof logo !== 'string' || logo.length > 4 * Math.ceil(maxLogoBytes / 3) + 23) {
    throw invalidLogo;
  }
  const match = logoDataUrl.exec(logo);
  if (!match) throw invalidLogo;

  const [, format, encoded] = match;
  const image = Buffer.from(encoded, 'base64');
  const matchesSignature = format === 'png'
    ? image.subarray(0, 8).equals(pngSignature)
    : image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
  if (image.length > maxLogoBytes || !matchesSignature || image.toString('base64') !== encoded) {
    throw invalidLogo;
  }

  try {
    // Embed a small, fully decoded image with the correct orientation.
    return await sharp(image, { limitInputPixels: 16_000_000 })
      .autoOrient()
      .resize(460, 248, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    throw new Error('Choose a readable PNG or JPEG logo with at most 16 megapixels.');
  }
}
