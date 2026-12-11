import {defineConfig} from 'vite';

// The build can live at /Free-Golf/ on Pages or at a local preview root.
export default defineConfig({base:'./',server:{watch:{ignored:[
  '**/.*-build/**','**/.*-release/**','**/scripts/**/*.html','**/test/**','**/.tree-*.html',
]}}});
