import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  const rootDir = __dirname;
  const adminSrcDir = path.resolve(rootDir, 'admin-src');
  const outDir = path.resolve(rootDir, 'admin-website');

  return {
    root: adminSrcDir,
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'finalize-standalone-admin-bundle',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error || !fs.existsSync(outDir)) {
            return;
          }

          const faviconSrc = path.resolve(rootDir, 'src/assets/images/opay_favicon.png');
          if (fs.existsSync(faviconSrc)) {
            fs.copyFileSync(faviconSrc, path.join(outDir, 'opay_favicon.png'));
          }

          fs.writeFileSync(
            path.join(outDir, 'config.js'),
            'window.OPAY_STORE_URL = "";\n',
            'utf8'
          );

          fs.writeFileSync(
            path.join(outDir, '_redirects'),
            '/* /index.html 200\n',
            'utf8'
          );

          fs.writeFileSync(
            path.join(outDir, 'vercel.json'),
            JSON.stringify(
              {
                rewrites: [{ source: '/(.*)', destination: '/index.html' }],
              },
              null,
              2
            ) + '\n',
            'utf8'
          );

          fs.writeFileSync(
            path.join(outDir, '.htaccess'),
            [
              '<IfModule mod_rewrite.c>',
              '  RewriteEngine On',
              '  RewriteCond %{REQUEST_FILENAME} !-f',
              '  RewriteCond %{REQUEST_FILENAME} !-d',
              '  RewriteRule ^ index.html [L]',
              '</IfModule>',
              '',
            ].join('\n'),
            'utf8'
          );

          fs.writeFileSync(
            path.join(outDir, 'README.txt'),
            [
              'O-Pay Standalone Admin Panel Website',
              '====================================',
              '1. Upload all files inside this folder (index.html, config.js, assets/, .htaccess, _redirects, opay_favicon.png) to your web hosting (cPanel public_html, Netlify, Vercel, or a subdomain).',
              '2. Open your uploaded Admin website URL in any browser.',
              '3. If hosted on a different domain from your main O-Pay store, set window.OPAY_STORE_URL in config.js OR enter your O-Pay store URL under "Store Server URL Settings" on the login screen.',
              '4. Sign in using your admin password.',
              '',
            ].join('\n'),
            'utf8'
          );
        },
      },
    ],
    resolve: {
      alias: {
        '@': rootDir,
      },
    },
    build: {
      outDir,
      emptyOutDir: true,
    },
  };
});
