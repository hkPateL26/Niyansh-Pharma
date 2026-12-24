const express = require('express');
const router = express.Router();
const AuditLog = require('../models/AuditLog');
const { protect, adminOnly, superAdminOnly } = require('../middleware/authMiddleware');

// @desc    Get paginated audit logs with search, category/action filters, and stats
// @route   GET /api/audit
// @access  Private / SuperAdmin & Admin
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      category = 'All',
      action = 'All',
      platform = 'All',
      search = '',
      admin = '',
      startDate,
      endDate
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const query = {};
    const andClauses = [];

    if (category && category !== 'All') {
      query.category = category;
    }

    if (action && action !== 'All') {
      query.action = action;
    }

    if (platform && platform !== 'All') {
      if (platform === 'mobile') {
        andClauses.push({
          $or: [
            { platform: 'android_app' },
            { platform: 'ios_app' },
            { device: { $regex: 'Android App|iOS App', $options: 'i' } }
          ]
        });
      } else if (platform === 'web') {
        andClauses.push({
          $or: [
            { platform: 'web' },
            { platform: null },
            { platform: '' }
          ]
        });
      } else {
        query.platform = platform;
      }
    }

    if (admin && admin.trim() !== '') {
      const escapedAdmin = admin.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      andClauses.push({
        $or: [
          { adminName: { $regex: escapedAdmin, $options: 'i' } },
          { adminEmail: { $regex: escapedAdmin, $options: 'i' } }
        ]
      });
    }

    if (search && search.trim() !== '') {
      const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = { $regex: escapedSearch, $options: 'i' };
      andClauses.push({
        $or: [
          { targetName: searchRegex },
          { details: searchRegex },
          { adminName: searchRegex },
          { adminEmail: searchRegex },
          { ipAddress: searchRegex },
          { action: searchRegex },
          { device: searchRegex },
          { platform: searchRegex }
        ]
      });
    }

    if (andClauses.length === 1) {
      query.$or = andClauses[0].$or;
    } else if (andClauses.length > 1) {
      query.$and = andClauses;
    }

    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) {
        query.timestamp.$gte = new Date(startDate);
      }
      if (endDate) {
        const endD = new Date(endDate);
        endD.setHours(23, 59, 59, 999);
        query.timestamp.$lte = endD;
      }
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [logs, total, totalAllTime, todayCount, loginCount, deleteCount, uniqueAdmins] = await Promise.all([
      AuditLog.find(query)
        .sort({ timestamp: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      AuditLog.countDocuments(query),
      AuditLog.countDocuments(),
      AuditLog.countDocuments({ timestamp: { $gte: todayStart } }),
      AuditLog.countDocuments({ action: 'LOGIN', timestamp: { $gte: todayStart } }),
      AuditLog.countDocuments({ action: 'DELETE' }),
      AuditLog.distinct('adminEmail')
    ]);

    res.json({
      success: true,
      logs,
      total,
      page: pageNum,
      pages: Math.max(1, Math.ceil(total / limitNum)),
      stats: {
        totalAllTime,
        todayCount,
        todayLogins: loginCount,
        totalDeletions: deleteCount,
        activeAdminCount: uniqueAdmins.length
      }
    });
  } catch (error) {
    console.error('Audit logs fetch error:', error);
    res.status(500).json({ success: false, message: 'Server error retrieving audit logs', error: error.message });
  }
});

// @desc    Export audit logs as CSV
// @route   GET /api/audit/export
// @access  Private / SuperAdmin
router.get('/export', protect, superAdminOnly, async (req, res) => {
  try {
    const logs = await AuditLog.find().sort({ timestamp: -1 }).limit(2000).lean();

    const headers = [
      'Timestamp (ISO)',
      'Date & Time (IST)',
      'Admin Name',
      'Admin Email',
      'Role',
      'Action',
      'Category',
      'Target Name',
      'Target ID',
      'Details',
      'IP Address',
      'Platform',
      'Device / Browser',
      'Status'
    ];

    const rows = logs.map(l => {
      const d = new Date(l.timestamp || l.createdAt);
      const istString = d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true });

      return [
        `"${d.toISOString()}"`,
        `"${istString}"`,
        `"${(l.adminName || '').replace(/"/g, '""')}"`,
        `"${(l.adminEmail || '').replace(/"/g, '""')}"`,
        `"${l.role || ''}"`,
        `"${l.action || ''}"`,
        `"${l.category || ''}"`,
        `"${(l.targetName || '').replace(/"/g, '""')}"`,
        `"${l.targetId || ''}"`,
        `"${(l.details || '').replace(/"/g, '""')}"`,
        `"${l.ipAddress || ''}"`,
        `"${(l.platform || 'web').replace(/"/g, '""')}"`,
        `"${(l.device || '').replace(/"/g, '""')}"`,
        `"${l.status || 'SUCCESS'}"`
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\r\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=Niyansh_Pharma_Audit_Logs_${Date.now()}.csv`);
    res.status(200).send(csvContent);
  } catch (error) {
    console.error('Audit logs export error:', error);
    res.status(500).json({ success: false, message: 'Failed to export audit logs', error: error.message });
  }
});

// @desc    Clear older audit logs (7-day default retention policy)
// @route   DELETE /api/audit/cleanup
// @access  Private / SuperAdmin & Admin
router.delete('/cleanup', protect, adminOnly, async (req, res) => {
  try {
    const days = parseInt(req.body?.days || req.query?.days || 7, 10);
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const result = await AuditLog.deleteMany({
      $or: [
        { timestamp: { $lt: cutoffDate } },
        { createdAt: { $lt: cutoffDate } }
      ]
    });

    res.json({
      success: true,
      message: `Cleaned up ${result.deletedCount} audit logs older than ${days} days.`,
      deletedCount: result.deletedCount
    });
  } catch (error) {
    console.error('Audit logs cleanup error:', error);
    res.status(500).json({ success: false, message: 'Failed to cleanup audit logs', error: error.message });
  }
});

module.exports = router;
