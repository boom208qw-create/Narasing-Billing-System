import { useState, useEffect } from 'react';
import { settingsAPI, roomAPI } from '../../services/api';
import { useNotification } from '../../contexts/NotificationContext';
import './PricingSettings.css';

function sortRoomsNaturally(roomList) {
    return [...roomList].sort((a, b) =>
        a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true, sensitivity: 'base' })
    );
}

function cleanExtras(extrasList) {
    return (extrasList || [])
        .map(item => ({
            name: (item.name || '').trim(),
            amount: Number(item.amount) || 0
        }))
        .filter(item => item.name !== '');
}

export default function PricingSettings() {
    const [rates, setRates] = useState({ waterRate: 18, electricRate: 8, roomRent: 0, extras: [] });
    const [rooms, setRooms] = useState([]);
    const [editingExtrasRoom, setEditingExtrasRoom] = useState(null);
    const [roomExtrasDraft, setRoomExtrasDraft] = useState([]);
    const { showToast, showConfirm } = useNotification();

    useEffect(() => {
        async function loadData() {
            try {
                const [ratesData, roomsData] = await Promise.all([
                    settingsAPI.getRates(),
                    roomAPI.getAll()
                ]);
                setRates({
                    waterRate: ratesData.waterRate ?? 0,
                    electricRate: ratesData.electricRate ?? 0,
                    roomRent: ratesData.roomRent ?? 0,
                    extras: Array.isArray(ratesData.extras)
                        ? ratesData.extras.map((item, idx) => ({
                            id: `default-${idx}-${Date.now()}`,
                            name: item.name || '',
                            amount: item.amount ?? ''
                        }))
                        : []
                });
                setRooms(sortRoomsNaturally(roomsData));
            } catch (error) {
                showToast('ไม่สามารถดึงข้อมูลตั้งราคาได้', 'error');
            }
        }
        loadData();
    }, []);

    function handleAddDefaultExtra() {
        setRates(prev => ({
            ...prev,
            extras: [...(prev.extras || []), { id: `new-${Date.now()}-${Math.random()}`, name: '', amount: '' }]
        }));
    }

    function handleUpdateDefaultExtra(id, field, value) {
        setRates(prev => ({
            ...prev,
            extras: (prev.extras || []).map(item =>
                item.id === id
                    ? { ...item, [field]: field === 'amount' ? (value === '' ? '' : Number(value)) : value }
                    : item
            )
        }));
    }

    function handleRemoveDefaultExtra(id) {
        setRates(prev => ({
            ...prev,
            extras: (prev.extras || []).filter(item => item.id !== id)
        }));
    }

    function buildRatesPayload() {
        return {
            waterRate: rates.waterRate === '' ? 0 : Number(rates.waterRate),
            electricRate: rates.electricRate === '' ? 0 : Number(rates.electricRate),
            roomRent: rates.roomRent === '' ? 0 : Number(rates.roomRent),
            extras: cleanExtras(rates.extras)
        };
    }

    async function handleSaveDefault() {
        const hasUnnamedAmount = (rates.extras || []).some(item => !item.name.trim() && Number(item.amount) > 0);
        if (hasUnnamedAmount) {
            showToast('กรุณากรอกชื่อรายการค่าใช้จ่ายเพิ่มเติมให้ครบถ้วน', 'error');
            return;
        }

        try {
            const saved = await settingsAPI.updateRates(buildRatesPayload());
            setRates({
                waterRate: saved.waterRate ?? 0,
                electricRate: saved.electricRate ?? 0,
                roomRent: saved.roomRent ?? 0,
                extras: (saved.extras || []).map((item, idx) => ({
                    id: `saved-${idx}-${Date.now()}`,
                    name: item.name || '',
                    amount: item.amount ?? ''
                }))
            });
            showToast('บันทึกราคาเริ่มต้นแล้ว', 'success');
        } catch (error) {
            showToast(error.message || 'เกิดข้อผิดพลาดในการบันทึกราคาเริ่มต้น', 'error');
        }
    }

    function handleApplyAll() {
        const hasUnnamedAmount = (rates.extras || []).some(item => !item.name.trim() && Number(item.amount) > 0);
        if (hasUnnamedAmount) {
            showToast('กรุณากรอกชื่อรายการค่าใช้จ่ายเพิ่มเติมให้ครบถ้วน', 'error');
            return;
        }

        showConfirm('ยืนยัน: ปรับราคาน้ำ ไฟ ค่าเช่า และค่าใช้จ่ายอื่นๆ ทุกห้องตามค่าเริ่มต้นนี้?', async () => {
            try {
                const payload = buildRatesPayload();
                await settingsAPI.updateRates(payload);
                const currentRooms = await settingsAPI.applyRatesToAllRooms(payload);
                setRooms(sortRoomsNaturally(currentRooms));
                showToast('ปรับราคาและค่าใช้จ่ายทุกห้องแล้ว', 'success');
            } catch (error) {
                showToast(error.message || 'เกิดข้อผิดพลาดในการปรับราคา', 'error');
            }
        });
    }

    async function handleRoomRateChange(roomNumber, field, value) {
        try {
            const updates = { [field]: value === '' ? '' : Number(value) };
            await roomAPI.update(roomNumber, updates);
            const data = await roomAPI.getAll();
            setRooms(sortRoomsNaturally(data));
        } catch (error) {
            showToast(error.message || 'เกิดข้อผิดพลาดในการปรับราคาห้อง', 'error');
        }
    }

    function openRoomExtrasModal(room) {
        setEditingExtrasRoom(room);
        setRoomExtrasDraft(
            Array.isArray(room.extras) && room.extras.length > 0
                ? room.extras.map((item, idx) => ({
                    id: `room-${room.roomNumber}-${idx}-${Date.now()}`,
                    name: item.name || '',
                    amount: item.amount ?? ''
                }))
                : [{ id: `room-new-${Date.now()}`, name: '', amount: '' }]
        );
    }

    function handleAddRoomDraftExtra() {
        setRoomExtrasDraft(prev => [
            ...prev,
            { id: `room-extra-${Date.now()}-${Math.random()}`, name: '', amount: '' }
        ]);
    }

    function handleUpdateRoomDraftExtra(id, field, value) {
        setRoomExtrasDraft(prev =>
            prev.map(item =>
                item.id === id
                    ? { ...item, [field]: field === 'amount' ? (value === '' ? '' : Number(value)) : value }
                    : item
            )
        );
    }

    function handleRemoveRoomDraftExtra(id) {
        setRoomExtrasDraft(prev => prev.filter(item => item.id !== id));
    }

    async function handleSaveRoomExtras() {
        if (!editingExtrasRoom) return;
        const hasUnnamedAmount = roomExtrasDraft.some(item => !item.name.trim() && Number(item.amount) > 0);
        if (hasUnnamedAmount) {
            showToast('กรุณากรอกชื่อรายการค่าใช้จ่ายเพิ่มเติมให้ครบถ้วน', 'error');
            return;
        }

        try {
            await roomAPI.update(editingExtrasRoom.roomNumber, {
                extras: cleanExtras(roomExtrasDraft)
            });
            const data = await roomAPI.getAll();
            setRooms(sortRoomsNaturally(data));
            setEditingExtrasRoom(null);
            showToast(`อัปเดตค่าใช้จ่ายเพิ่มเติมห้อง ${editingExtrasRoom.roomNumber} แล้ว`, 'success');
        } catch (error) {
            showToast(error.message || 'เกิดข้อผิดพลาดในการบันทึกค่าใช้จ่ายเพิ่มเติม', 'error');
        }
    }

    return (
        <div className="pricing-settings" id="pricingSettingsPage">
            <h2 className="admin-page-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" /></svg>
                ตั้งราคาน้ำ / ไฟ / ค่าเช่า
            </h2>

            {/* Default Rates */}
            <div className="glass-card pricing-section">
                <h3 className="section-subtitle">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" /></svg>
                    ราคาเริ่มต้น (ใช้กับห้องใหม่)
                </h3>
                <div className="default-rates-row">
                    <div className="rate-input-group">
                        <label>ค่าน้ำ (บาท/หน่วย)</label>
                        <input type="number" className="input" value={rates.waterRate}
                            onChange={e => setRates(prev => ({ ...prev, waterRate: e.target.value === '' ? '' : Number(e.target.value) }))} />
                    </div>
                    <div className="rate-input-group">
                        <label>ค่าไฟ (บาท/หน่วย)</label>
                        <input type="number" className="input" value={rates.electricRate}
                            onChange={e => setRates(prev => ({ ...prev, electricRate: e.target.value === '' ? '' : Number(e.target.value) }))} />
                    </div>
                    <div className="rate-input-group">
                        <label>ค่าเช่า (บาท)</label>
                        <input type="number" className="input" value={rates.roomRent}
                            onChange={e => setRates(prev => ({ ...prev, roomRent: e.target.value === '' ? '' : Number(e.target.value) }))} />
                    </div>
                </div>

                {/* Default Extra Charges */}
                <div className="default-extras-section">
                    <div className="extras-header">
                        <label className="extras-title">ค่าใช้จ่ายอื่นๆ / เพิ่มเติม</label>
                        <button type="button" className="add-extra-rate-btn" onClick={handleAddDefaultExtra}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <line x1="12" y1="5" x2="12" y2="19" />
                                <line x1="5" y1="12" x2="19" y2="12" />
                            </svg>
                            เพิ่มค่าใช้จ่าย
                        </button>
                    </div>

                    {rates.extras && rates.extras.length > 0 ? (
                        <div className="extras-list">
                            {rates.extras.map(extra => (
                                <div className="extra-item-row" key={extra.id}>
                                    <input
                                        type="text"
                                        className="input extra-name-input"
                                        placeholder="ชื่อรายการ (เช่น ค่าขยะ, ค่าส่วนกลาง, Wi-Fi)"
                                        value={extra.name}
                                        onChange={e => handleUpdateDefaultExtra(extra.id, 'name', e.target.value)}
                                    />
                                    <div className="extra-amount-wrap">
                                        <input
                                            type="number"
                                            className="input extra-amount-input"
                                            placeholder="จำนวนเงิน"
                                            value={extra.amount}
                                            onChange={e => handleUpdateDefaultExtra(extra.id, 'amount', e.target.value)}
                                        />
                                        <span className="extra-unit-label">บาท</span>
                                    </div>
                                    <button
                                        type="button"
                                        className="remove-extra-rate-btn"
                                        onClick={() => handleRemoveDefaultExtra(extra.id)}
                                        title="ลบรายการ"
                                    >
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <line x1="18" y1="6" x2="6" y2="18" />
                                            <line x1="6" y1="6" x2="18" y2="18" />
                                        </svg>
                                    </button>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="extras-empty-hint">
                            ยังไม่มีค่าใช้จ่ายเพิ่มเติม — กด &quot;+ เพิ่มค่าใช้จ่าย&quot; เพื่อเพิ่ม เช่น ค่าขยะ, ค่าส่วนกลาง, ค่าอินเทอร์เน็ต
                        </p>
                    )}
                </div>

                <div className="rate-actions default-rate-actions">
                    <button className="submit-btn" onClick={handleSaveDefault}>บันทึก</button>
                    <button className="apply-all-btn" onClick={handleApplyAll}>Apply All ทุกห้อง</button>
                </div>
            </div>

            {/* Per-Room Rates */}
            <div className="glass-card pricing-section">
                <h3 className="section-subtitle">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>
                    ราคาเฉพาะห้อง
                </h3>
                <div className="table-wrapper">
                    <table className="admin-table">
                        <thead>
                            <tr>
                                <th>ห้อง</th>
                                <th>ผู้เช่า</th>
                                <th className="align-right">ค่าน้ำ/หน่วย</th>
                                <th className="align-right">ค่าไฟ/หน่วย</th>
                                <th className="align-right">ค่าเช่า</th>
                                <th>ค่าใช้จ่ายอื่นๆ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rooms.map(room => {
                                const roomExtras = Array.isArray(room.extras) ? room.extras : [];
                                return (
                                    <tr key={room.roomNumber}>
                                        <td className="room-cell">{room.roomNumber}</td>
                                        <td>{room.tenantName || '-'}</td>
                                        <td className="align-right">
                                            <input type="number" className="inline-input" value={room.waterRate}
                                                onChange={e => handleRoomRateChange(room.roomNumber, 'waterRate', e.target.value)} />
                                        </td>
                                        <td className="align-right">
                                            <input type="number" className="inline-input" value={room.electricRate}
                                                onChange={e => handleRoomRateChange(room.roomNumber, 'electricRate', e.target.value)} />
                                        </td>
                                        <td className="align-right">
                                            <input type="number" className="inline-input" value={room.roomRent}
                                                onChange={e => handleRoomRateChange(room.roomNumber, 'roomRent', e.target.value)} />
                                        </td>
                                        <td>
                                            <div className="room-extras-cell">
                                                {roomExtras.length > 0 ? (
                                                    <div className="room-extras-tags">
                                                        {roomExtras.map((item, idx) => (
                                                            <span className="extra-tag" key={idx}>
                                                                {item.name}: {(Number(item.amount) || 0).toLocaleString()}
                                                            </span>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <span className="no-extras-text">-</span>
                                                )}
                                                <button
                                                    type="button"
                                                    className="edit-room-extras-btn"
                                                    onClick={() => openRoomExtrasModal(room)}
                                                    title={`จัดการค่าใช้จ่ายอื่นๆ ห้อง ${room.roomNumber}`}
                                                >
                                                    {roomExtras.length > 0 ? 'แก้ไข' : '+ เพิ่ม'}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Per-Room Extra Charges Modal */}
            {editingExtrasRoom && (
                <div className="modal-overlay" onClick={() => setEditingExtrasRoom(null)}>
                    <div className="modal-content glass-card room-extras-modal" onClick={e => e.stopPropagation()}>
                        <h3 className="modal-title">ค่าใช้จ่ายอื่นๆ — ห้อง {editingExtrasRoom.roomNumber}</h3>

                        <div className="extras-header">
                            <label className="extras-title">รายการค่าใช้จ่ายประจำเดือน</label>
                            <button type="button" className="add-extra-rate-btn" onClick={handleAddRoomDraftExtra}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <line x1="12" y1="5" x2="12" y2="19" />
                                    <line x1="5" y1="12" x2="19" y2="12" />
                                </svg>
                                เพิ่มรายการ
                            </button>
                        </div>

                        {roomExtrasDraft.length > 0 ? (
                            <div className="extras-list">
                                {roomExtrasDraft.map(extra => (
                                    <div className="extra-item-row" key={extra.id}>
                                        <input
                                            type="text"
                                            className="input extra-name-input"
                                            placeholder="ชื่อรายการ (เช่น ค่าขยะ, Wi-Fi)"
                                            value={extra.name}
                                            onChange={e => handleUpdateRoomDraftExtra(extra.id, 'name', e.target.value)}
                                        />
                                        <div className="extra-amount-wrap">
                                            <input
                                                type="number"
                                                className="input extra-amount-input"
                                                placeholder="จำนวนเงิน"
                                                value={extra.amount}
                                                onChange={e => handleUpdateRoomDraftExtra(extra.id, 'amount', e.target.value)}
                                            />
                                            <span className="extra-unit-label">บาท</span>
                                        </div>
                                        <button
                                            type="button"
                                            className="remove-extra-rate-btn"
                                            onClick={() => handleRemoveRoomDraftExtra(extra.id)}
                                            title="ลบรายการ"
                                        >
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <line x1="18" y1="6" x2="6" y2="18" />
                                                <line x1="6" y1="6" x2="18" y2="18" />
                                            </svg>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="extras-empty-hint">ไม่มีค่าใช้จ่ายเพิ่มเติมสำหรับห้องนี้</p>
                        )}

                        <div className="modal-actions">
                            <button type="button" className="submit-btn" onClick={handleSaveRoomExtras}>
                                บันทึก
                            </button>
                            <button type="button" className="cancel-btn" onClick={() => setEditingExtrasRoom(null)}>
                                ยกเลิก
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
