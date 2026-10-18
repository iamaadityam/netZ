import neo4j, { Driver } from 'neo4j-driver';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const requiredEnv = ['NEO4J_URI', 'NEO4J_USERNAME', 'NEO4J_PASSWORD'] as const;
const missingEnv = requiredEnv.filter((name) => !process.env[name]);
if (missingEnv.length) {
  throw new Error(`Missing required Neo4j settings: ${missingEnv.join(', ')}. Copy .env.example to .env and add your Aura credentials.`);
}

export const driver: Driver = neo4j.driver(
  process.env.NEO4J_URI!,
  neo4j.auth.basic(process.env.NEO4J_USERNAME!, process.env.NEO4J_PASSWORD!),
);
export const session = () => driver.session({ database: process.env.NEO4J_DATABASE ?? 'neo4j' });
export const asNumber = (value: unknown) => neo4j.isInt(value) ? value.toNumber() : value;
