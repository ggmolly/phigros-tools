// stands for the site's server framework, which its components' files import: none of them asks the server here
const call = new Proxy(() => undefined, { get: () => () => call }) as () => unknown;
export const createServerFn = () => call;
export const getCookie = call;
export const getRequestHeader = call;
export const serverFetch = call;
