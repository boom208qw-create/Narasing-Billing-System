import Settings from '../models/Settings.js';
import Room from '../models/Room.js';

// GET /api/settings
export const getSettings = async (req, res) => {
    try {
        const settings = await Settings.getAll(req.userId);
        res.json(settings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// PUT /api/settings
export const updateSettings = async (req, res) => {
    try {
        const settings = await Settings.setMultiple(req.body, req.userId);
        res.json(settings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

function sanitizeExtras(extras) {
    if (!Array.isArray(extras)) return [];
    return extras
        .map(item => ({
            name: typeof item?.name === 'string' ? item.name.trim() : '',
            amount: Number(item?.amount) || 0
        }))
        .filter(item => item.name !== '');
}

// GET /api/settings/rates
export const getRates = async (req, res) => {
    try {
        const all = await Settings.getAll(req.userId);
        res.json({
            waterRate: Number(all.waterRate) || 0,
            electricRate: Number(all.electricRate) || 0,
            roomRent: Number(all.roomRent) || 0,
            extras: sanitizeExtras(all.extras)
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// PUT /api/settings/rates
export const updateRates = async (req, res) => {
    try {
        const { waterRate, electricRate, roomRent, extras } = req.body;
        const updates = {};
        if (waterRate !== undefined) updates.waterRate = Number(waterRate) || 0;
        if (electricRate !== undefined) updates.electricRate = Number(electricRate) || 0;
        if (roomRent !== undefined) updates.roomRent = Number(roomRent) || 0;
        if (extras !== undefined) updates.extras = sanitizeExtras(extras);
        const settings = await Settings.setMultiple(updates, req.userId);
        res.json({
            waterRate: Number(settings.waterRate) || 0,
            electricRate: Number(settings.electricRate) || 0,
            roomRent: Number(settings.roomRent) || 0,
            extras: sanitizeExtras(settings.extras)
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// PUT /api/settings/rates/apply-all
export const applyRatesToAllRooms = async (req, res) => {
    try {
        const { waterRate, electricRate, roomRent, extras } = req.body;
        const updates = {};
        if (waterRate !== undefined) updates.waterRate = Number(waterRate) || 0;
        if (electricRate !== undefined) updates.electricRate = Number(electricRate) || 0;
        if (roomRent !== undefined) updates.roomRent = Number(roomRent) || 0;
        if (extras !== undefined) updates.extras = sanitizeExtras(extras);

        // Only update rooms belonging to this user
        await Room.updateMany({ userId: req.userId }, { $set: updates });
        const rooms = await Room.find({ userId: req.userId }).sort({ roomNumber: 1 });
        res.json(rooms);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};
