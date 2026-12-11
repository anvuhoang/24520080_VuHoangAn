#!/usr/bin/env node
// Ex_2/src/index.ts — the stdio entry point. Only JSON-RPC goes to stdout; every log goes to stderr.
import { resolve } from 'node:path';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createAuditServer, SERVER_NAME } from './server.ts';

const root = resolve(process.env['AUDIT_ROOT'] ?? process.argv[2] ?? process.cwd());

serveStdio(() => createAuditServer(root));
process.stderr.write(`[${SERVER_NAME}] ready on stdio, root: ${root}\n`);
