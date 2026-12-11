import { registerHooks } from 'node:module'

const hostModules = {
  react: 'export const useEffect = () => {}; export const useState = () => []',
  'react/jsx-runtime': 'export const jsx = () => null; export const jsxs = () => null',
  '@hermes/plugin-sdk': "export const ROUTES_AREA = 'routes'; export const SIDEBAR_NAV_AREA = 'nav'; export const Streamdown = () => null; export const Input = () => null",
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const source = hostModules[specifier]
    if (source === undefined) return nextResolve(specifier, context)
    return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true }
  },
})
