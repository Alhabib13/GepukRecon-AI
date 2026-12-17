import { ApiError } from '../utils/ApiError.js';
import * as shiftService from '../services/shift.service.js';

function shiftId(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw ApiError.badRequest('ID shift tidak valid');
  return id;
}

export async function open(req, res) {
  const shift = await shiftService.openShift(req.body, req.user);
  res.status(201).json({ status: 'success', message: `Shift ${shift.code} dibuka`, data: { shift } });
}

export async function current(_req, res) {
  const shift = await shiftService.getCurrent();
  res.json({ status: 'success', data: { shift } });
}

export async function list(req, res) {
  const items = await shiftService.listShifts(req.validatedQuery);
  res.json({ status: 'success', data: { items } });
}

export async function detail(req, res) {
  const shift = await shiftService.getDetail(shiftId(req));
  res.json({ status: 'success', data: { shift } });
}

export async function close(req, res) {
  const shift = await shiftService.closeShift(shiftId(req), req.body, req.user);
  const message = shift.summary.overallStatus === 'MATCH'
    ? 'Shift ditutup: stok dan uang sesuai'
    : 'Shift ditutup: terdapat selisih yang perlu dicek';
  res.json({ status: 'success', message, data: { shift } });
}

export async function preview(req, res) {
  const result = await shiftService.previewClose(shiftId(req), req.body);
  res.json({ status: 'success', message: 'Pratinjau dihitung, belum disimpan', data: { preview: result } });
}

export async function verify(req, res) {
  const shift = await shiftService.verifyShift(shiftId(req), req.user);
  res.json({ status: 'success', message: 'Serah terima shift diverifikasi', data: { shift } });
}
