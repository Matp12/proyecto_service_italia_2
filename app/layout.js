import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

export const metadata = { title: 'Inventario y pedidos | Service Italia', description: 'Escaneá etiquetas Code 39, organizá tus gavetas y prepará pedidos de depósito.' }
export const viewport = { themeColor: '#f5f7f6', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }) {
  return <html lang="es" className={`app-background ${geist.variable} ${geistMono.variable}`}><body>{children}</body></html>
}
