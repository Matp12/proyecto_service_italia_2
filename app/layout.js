import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

export const metadata = { title: 'Inventario | Service Italia', description: 'Escaneá etiquetas y organizá tu inventario de forma simple.' }
export const viewport = { themeColor: '#f5f7f6', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }) {
  return <html lang="es" className={`${geist.variable} ${geistMono.variable}`}><body>{children}</body></html>
}
