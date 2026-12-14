"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.harvestflowReview = harvestflowReview;
const types_1 = require("../types");
function parseScore(rawScore) {
    if (rawScore === undefined || rawScore === null || rawScore === '') {
        return {};
    }
    const numeric = typeof rawScore === 'number' ? rawScore : Number(rawScore);
    if (!Number.isInteger(numeric) || numeric < types_1.SCORE_MIN || numeric > types_1.SCORE_MAX) {
        return {
            error: `Invalid score "${rawScore}". Score must be an integer between ${types_1.SCORE_MIN} and ${types_1.SCORE_MAX}.`,
        };
    }
    return { score: numeric };
}
async function harvestflowReview(client, args) {
    try {
        const action = args.action;
        if (!action) {
            return { success: false, error: 'Missing required parameter: action' };
        }
        if (action === 'pending') {
            const page = args.page ? parseInt(args.page, 10) : 1;
            const pageSize = args.page_size ? parseInt(args.page_size, 10) : 20;
            const pending = await client.getPendingReviews(page, pageSize);
            return { success: true, data: pending };
        }
        if (action === 'approve') {
            if (!args.session_id) {
                return { success: false, error: 'Missing required parameter: session_id' };
            }
            const parsed = parseScore(args.score);
            if (parsed.error) {
                return { success: false, error: parsed.error };
            }
            const result = await client.approveSession(args.session_id, args.notes, parsed.score);
            return { success: true, data: result };
        }
        if (action === 'reject') {
            if (!args.session_id) {
                return { success: false, error: 'Missing required parameter: session_id' };
            }
            const parsed = parseScore(args.score);
            if (parsed.error) {
                return { success: false, error: parsed.error };
            }
            const result = await client.rejectSession(args.session_id, args.notes, parsed.score);
            return { success: true, data: result };
        }
        if (action === 'batch_approve') {
            if (!args.session_ids || !Array.isArray(args.session_ids)) {
                return { success: false, error: 'Missing or invalid parameter: session_ids (must be array)' };
            }
            const result = await client.batchApprove(args.session_ids);
            return { success: true, data: result };
        }
        if (action === 'batch_reject') {
            if (!args.session_ids || !Array.isArray(args.session_ids)) {
                return { success: false, error: 'Missing or invalid parameter: session_ids (must be array)' };
            }
            const result = await client.batchReject(args.session_ids);
            return { success: true, data: result };
        }
        return { success: false, error: `Invalid action: ${action}` };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
}
//# sourceMappingURL=review.js.map