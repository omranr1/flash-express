import 'reflect-metadata'
import { existsSync } from 'node:fs'

if (existsSync('.env')) process.loadEnvFile('.env')

const { NestFactory } = await import('@nestjs/core')
const { default: cookieParser } = await import('cookie-parser')
const { default: helmet } = await import('helmet')
const { AppModule } = await import('./app.module.js')
const { config } = await import('./config.js')

const app = await NestFactory.create(AppModule, { cors: false })
app.setGlobalPrefix('api')
app.use(helmet())
app.use(cookieParser())
if (config.CORS_ORIGINS.length) app.enableCors({ origin: config.CORS_ORIGINS, credentials: true })
app.enableShutdownHooks()
// Vercel and Render sit in front of the API; trust their X-Forwarded-For so rate limits apply per customer.
app.getHttpAdapter().getInstance().set('trust proxy', config.TRUST_PROXY_HOPS)

await app.listen(config.PORT)
console.log(`FLASH API listening on :${config.PORT}`)
