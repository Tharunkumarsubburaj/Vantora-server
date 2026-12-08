const BusinessSettings = require('../models/BusinessSettings');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { removeUpload } = require('../utils/fileUtils');
const { stateNameByCode } = require('../utils/indianStates');

const getOrCreate = async (userId) =>
  (await BusinessSettings.findOne({ userId })) || BusinessSettings.create({ userId });

exports.get = asyncHandler(async (req, res) => {
  res.json({ success: true, settings: await getOrCreate(req.userId) });
});

const BUSINESS_FIELDS = ['businessName', 'ownerName', 'phone', 'email', 'address', 'gstin', 'invoicePrefix', 'invoiceFormat', 'footerMessage'];

exports.update = asyncHandler(async (req, res) => {
  const s = await getOrCreate(req.userId);
  BUSINESS_FIELDS.forEach((k) => { if (req.body[k] !== undefined) s[k] = req.body[k]; });

  if (req.body.stateCode !== undefined) {
    s.stateCode = req.body.stateCode;
    s.state = stateNameByCode(req.body.stateCode);
  }
  if (req.body.gst) {
    const g = req.body.gst;
    if (g.enabled !== undefined) s.gst.enabled = Boolean(g.enabled);
    if (g.defaultRate !== undefined) s.gst.defaultRate = Number(g.defaultRate);
    if (g.priceMode !== undefined) s.gst.priceMode = g.priceMode;
    if (Array.isArray(g.allowedRates)) s.gst.allowedRates = [...new Set(g.allowedRates.map(Number))].sort((a, b) => a - b);
  }
  if (s.gst.enabled && s.gstin && !s.stateCode) throw ApiError.badRequest('Select the business state that matches the GSTIN');
  if (s.gstin && s.stateCode && !s.gstin.startsWith(s.stateCode)) {
    throw ApiError.badRequest('The first two digits of the GSTIN must match the selected state code');
  }
  await s.save();
  res.json({ success: true, settings: s });
});

exports.uploadLogo = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Choose an image to upload');
  const s = await getOrCreate(req.userId);
  const old = s.logo;
  s.logo = req.file.publicPath;
  await s.save();
  removeUpload(old);
  res.json({ success: true, settings: s });
});

exports.removeLogo = asyncHandler(async (req, res) => {
  const s = await getOrCreate(req.userId);
  removeUpload(s.logo);
  s.logo = '';
  await s.save();
  res.json({ success: true, settings: s });
});
