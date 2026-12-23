# Browser media dependencies

The browser video bundle contains **Mediabunny 1.62.1**, copyright Vanilagy and contributors, under Mozilla Public License 2.0. The complete MPL is supplied in **MEDIA-MPL-2.0.txt**. The application's original MIT source is separate.

Complete preferred TypeScript source, all pinned shared parser helpers missing from the npm source package, original metadata/licenses, and the Roamframe bundle entry/build script are supplied in **media-sources.tar.gz**. The shared sources' upstream version, URL and hashes are in **scripts/media-shared/PROVENANCE.json**. Core library source is unmodified; Roamframe exports only the interfaces it needs: the canvas H.264 encoder and MP4 muxer for the film, and the MP4, MOV, WebM and Matroska readers for videos people add to it. Preserve these source/license notices when redistributing.

Upstream source: https://github.com/Vanilagy/mediabunny/tree/v1.62.1 . Install development dependencies and run **node scripts/vendor-media.mjs** to rebuild the local browser bundle and source archive. If updating Mediabunny, also update the pinned shared TypeScript sources and provenance; the build rejects a mismatched version/hash.

Roamframe 1.2 film export is silent and creates no audio track. No FFmpeg library, AAC extension, WebAssembly runtime, audio worker, or server encoder is shipped or needed. The earlier AAC/FFmpeg files and their notices were retired together. Generic codec-format parser TypeScript in Mediabunny's complete source is ordinary MPL source, not a bundled FFmpeg runtime.
