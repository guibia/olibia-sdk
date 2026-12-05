// What exists for the code of an app, and what does not.

export const id = (): string => crypto.randomUUID();

export const later = (run: () => void): number => setTimeout(run, 100);

export const log = (message: string): void => console.info(message, new URL('https://docs.example.com').hostname);

// @ts-expect-error there is no DOM inside Olibia
export const title = document.title;

// @ts-expect-error there is no window inside Olibia
export const width = window.innerWidth;

// @ts-expect-error there is no Node inside Olibia
export const environment = process.env;

// @ts-expect-error there is no browser storage inside Olibia
export const stored = localStorage.getItem('key');

// @ts-expect-error the network goes through `fetch` of `olibia/client`
export const response = fetch('https://api.example.com');
