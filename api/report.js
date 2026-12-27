// Receives ONE file that Lectern could not open, sent by the person on purpose (button "Send this file to the developer").
// It is stored in a Vercel Blob store as reports/<date>-<random>.<ext> — the original name is never sent. Needs a Blob store connected to
// the project (environment variable BLOB_READ_WRITE_TOKEN). The store should be PRIVATE: only the project owner can read the files.
const { put } = require('@vercel/blob');
const MAX = 4000000;
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Lectern-Ext, X-Lectern-Ver');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).end();
  const ext = String(req.headers['x-lectern-ext'] || '');
  const ver = String(req.headers['x-lectern-ver'] || '').slice(0, 16).replace(/[^0-9.]/g, '');
  const body = req.body;
  if (!/^[a-z0-9]{1,8}$/.test(ext) || !Buffer.isBuffer(body) || !body.length || body.length > MAX) return res.status(400).end();
  try {
    const day = new Date().toISOString().slice(0, 10);
    await put('reports/' + day + '-v' + ver + '.' + ext, body, { access: process.env.LECTERN_BLOB_ACCESS || 'private', addRandomSuffix: true, contentType: 'application/octet-stream' });
    console.log('LECTERN_REPORT ' + JSON.stringify({ day, ver, ext, bytes: body.length }));
    res.status(204).end();
  } catch (e) {
    console.log('LECTERN_REPORT_FAILED ' + String(e && e.message).slice(0, 200));
    res.status(500).end();
  }
};
