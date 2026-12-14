import { HarvestFlowClient } from '../client';
import { SCORE_MAX, SCORE_MIN, ToolResult } from '../types';

function parseScore(rawScore: unknown): { score?: number; error?: string } {
  if (rawScore === undefined || rawScore === null || rawScore === '') {
    return {};
  }
  const numeric = typeof rawScore === 'number' ? rawScore : Number(rawScore);
  if (!Number.isInteger(numeric) || numeric < SCORE_MIN || numeric > SCORE_MAX) {
    return {
      error: `Invalid score "${rawScore}". Score must be an integer between ${SCORE_MIN} and ${SCORE_MAX}.`,
    };
  }
  return { score: numeric };
}

export async function harvestflowReview(
  client: HarvestFlowClient,
  args: any
): Promise<ToolResult<any>> {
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
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
