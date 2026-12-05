/** @type {import('next').NextConfig} */
const nextConfig = {
  // kuromoji lit son dictionnaire sur disque : on le garde hors du bundle et on l'inclut dans le déploiement
  serverExternalPackages: ['kuromoji'],
  outputFileTracingIncludes: { '/api/analyze': ['./node_modules/kuromoji/dict/**/*'] },
};
export default nextConfig;
