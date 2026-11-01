export const IMAGE_TOOL_ID = "product-image-batch";

// The registry is the extension point for nine future tools. No placeholder tools are enabled.
export const tools = [{
  id: IMAGE_TOOL_ID,
  name: "商品图片批量处理",
  description: "统一尺寸、压缩与水印，在浏览器里完成。",
  href: `/tools/${IMAGE_TOOL_ID}`,
  status: "mvp" as const,
}];
export const TOOL_CAPACITY = 10;
