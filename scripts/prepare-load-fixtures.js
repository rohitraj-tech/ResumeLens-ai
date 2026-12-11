// Only for an isolated, local synthetic load-test database; never use production data.
import { writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import { loadConfig } from '../server/src/config/env.js';
import { User, Session } from '../server/src/modules/auth/auth.models.js';
import { Resume, JobDescription } from '../server/src/modules/documents/document.models.js';
import { runAnalysis } from '../server/src/modules/analysis/analysis.service.js';

const config = loadConfig();
const mongoUrl = new URL(config.MONGODB_URI);
if (
  config.NODE_ENV !== 'test' ||
  config.AI_PROVIDER !== 'mock' ||
  mongoUrl.hostname !== '127.0.0.1' ||
  !mongoUrl.pathname.startsWith('/resumelens_load_')
)
  throw new Error('Fixtures require test mode, mock AI and a local resumelens_load_ database.');
const count = Number(process.env.LOAD_USERS || 150);
if (!Number.isInteger(count) || count < 1 || count > 150)
  throw new Error('LOAD_USERS must be 1–150.');
const destination = new URL('../tests/load/.fixtures.json', import.meta.url);
const runId = randomUUID();
const text = 'SKILLS\nReact JavaScript\nEXPERIENCE\nBuilt synthetic React applications.';
const hash = createHash('sha256').update(text).digest('hex');
await mongoose.connect(config.MONGODB_URI, { maxPoolSize: config.MONGODB_POOL_MAX });
try {
  const passwordHash = await bcrypt.hash('synthetic-load-password-123', 12);
  const users = await User.insertMany(
    Array.from({ length: count }, (_, index) => ({
      name: 'Synthetic Load User',
      email: `${runId}-${index}@example.test`,
      passwordHash
    }))
  );
  const expiresAt = new Date(Date.now() + 6 * 3600000);
  const sessions = await Session.insertMany(
    users.map((user) => ({ userId: user._id, credentialVersion: 0, expiresAt }))
  );
  const resumes = await Resume.insertMany(
    users.map((user) => ({ owner: user._id, name: 'Synthetic resume', text, contentHash: hash }))
  );
  const jobs = await JobDescription.insertMany(
    users.map((user) => ({
      owner: user._id,
      title: 'Synthetic engineer',
      company: 'Example',
      description: 'Required React and JavaScript. Preferred Python.',
      preferredSkills: ['Python']
    }))
  );
  const fixtures = [];
  for (let i = 0; i < count; i++) {
    const analysis = await runAnalysis({
      owner: users[i]._id,
      resumeId: resumes[i]._id,
      jobId: jobs[i]._id,
      config
    });
    const token = jwt.sign({ sid: String(sessions[i]._id) }, config.JWT_SECRET, {
      algorithm: 'HS256',
      subject: String(users[i]._id),
      expiresIn: 6 * 3600
    });
    fixtures.push({
      cookie: `resumelens_session=${token}`,
      resumeId: String(resumes[i]._id),
      jobId: String(jobs[i]._id),
      analysisId: String(analysis._id)
    });
  }
  await writeFile(destination, JSON.stringify(fixtures), { flag: 'wx', mode: 0o600 });
  const pdf = new PDFDocument();
  const chunks = [];
  pdf.on('data', (chunk) => chunks.push(chunk));
  const complete = new Promise((resolve) => pdf.on('end', () => resolve(Buffer.concat(chunks))));
  pdf.text('Synthetic resume. Built React applications.');
  pdf.end();
  await writeFile(new URL('../tests/load/.synthetic.pdf', import.meta.url), await complete, {
    flag: 'wx',
    mode: 0o600
  });
  console.log(
    `Created ${count} synthetic load-test users and analyses in the isolated test database.`
  );
} finally {
  await mongoose.disconnect();
}
