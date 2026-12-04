import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'Telegram — веб-чат',description:'React-клиент Telegram через GREEN-API',robots:{index:false,follow:false}};
// Относительный адрес: иконка работает и в корне, и по адресу /telegram-chat/ на GitHub Pages.
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="ru"><head><link rel="icon" href="favicon.svg"/></head><body>{children}</body></html>;}
