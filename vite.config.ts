import { defineConfig } from 'vite'

export default defineConfig(({ isSsrBuild }) =>
  isSsrBuild
    ? {}
    : {
        build: {
          manifest: true,
          rolldownOptions: {
            output: {
              codeSplitting: {
                // Avoid a separate HTTP request for each shared icon.
                groups: [
                  { name: 'framework', test: /node_modules\/(?:react|react-dom|scheduler)\// },
                  {
                    name: 'icons',
                    test: /node_modules\/lucide-react\//,
                    includeDependenciesRecursively: false,
                  },
                ],
              },
            },
          },
        },
      },
)
