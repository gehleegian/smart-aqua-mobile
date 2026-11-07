// Device claiming through the claimDevice callable (docs/access-model.md and
// docs/merge-pr8-notes.md in the web repo). Gian's ID-only /api/devices/claim
// route is superseded: the claim code on the label is required, and the first
// claim creates the owner's organization. The server re-validates everything.
import { auth } from '@/firebase';
import { setActiveOrg } from './org-context';
import { callFunction, refreshOrgContext, type ClaimResult } from './org-service';
import type { ClaimPayload } from '@/utils/claim-uri';

export async function claimDevice(
  payload: ClaimPayload,
  details: { aquariumName: string; orgName?: string; orgId?: string }
): Promise<ClaimResult> {
  const result = await callFunction<ClaimResult>('claimDevice', {
    deviceId: payload.deviceId,
    claimCode: payload.claimCode,
    aquariumName: details.aquariumName.trim(),
    ...(details.orgName?.trim() ? { orgName: details.orgName.trim() } : {}),
    ...(details.orgId ? { orgId: details.orgId } : {}),
  });
  const uid = auth?.currentUser?.uid;
  if (uid) await refreshOrgContext(uid);
  setActiveOrg(result.orgId);
  return result;
}
