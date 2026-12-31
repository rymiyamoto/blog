import fs from 'fs';
import path from 'path';
import { getDocsPath } from '@/utils/paths';
import { POST_TEMPLATE } from '../../../scripts/lib/post-template';

function createPage(fileName: string): void {
  if (!fileName) {
    console.error('ファイル名を指定してください（例: 2025-07-12）');
    process.exit(1);
  }

  const postsDir = getDocsPath('posts');
  if (!fs.existsSync(postsDir)) {
    fs.mkdirSync(postsDir, { recursive: true });
  }

  const filePath = path.join(postsDir, `${fileName}.md`);
  if (fs.existsSync(filePath)) {
    console.error('同名のファイルが既に存在します');
    process.exit(1);
  }
  fs.writeFileSync(filePath, POST_TEMPLATE, 'utf8');
  console.log(`作成しました: ${filePath}`);
}

const fileName = process.argv[2];
createPage(fileName);
