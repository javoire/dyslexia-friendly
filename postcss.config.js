// Import the plugin rather than naming it: postcss-loader would resolve a name
// from its own location, which under pnpm/Bazel can't see this package's deps.
import tailwindcss from '@tailwindcss/postcss';

export default {
  plugins: [tailwindcss()],
};
