import ImageKit, { toFile } from "@imagekit/nodejs";

let _client: InstanceType<typeof ImageKit> | null = null;

function getImageKit(): InstanceType<typeof ImageKit> {
  if (_client) return _client;

  const privateKey = Netlify.env.get("IMAGEKIT_PRIVATE_KEY");

  if (!privateKey) {
    throw new Error("IMAGEKIT_PRIVATE_KEY environment variable is not set");
  }

  _client = new ImageKit({ privateKey });
  return _client;
}

export async function uploadScreenshot(
  base64Data: string,
  fileName: string
): Promise<string> {
  const client = getImageKit();

  // Remove data URL prefix if present, ImageKit accepts raw base64 strings
  const cleanBase64 = base64Data.replace(/^data:image\/\w+;base64,/, "");

  // Use toFile to convert Buffer into an Uploadable
  const buffer = Buffer.from(cleanBase64, "base64");
  const uploadableFile = await toFile(buffer, `dokpub_${fileName}_${Date.now()}.jpg`, {
    type: "image/jpeg",
  });

  const response = await client.files.upload({
    file: uploadableFile,
    fileName: `dokpub_${fileName}_${Date.now()}.jpg`,
    folder: "/dokpub",
  });

  return response.url || "";
}
