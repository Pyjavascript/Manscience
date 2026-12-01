

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

// 1. Standalone Function to Handle Fetching Items (GET)
// Webflow returns at most 100 items per request, so keep paging until every item is loaded.
// With liveOnly (GET ?live=1) it returns just the ids of the items on the live site.
async function handleGetItems(collectionId: string, token: string, liveOnly = false) {
  const baseUrl = `https://api.webflow.com/v2/collections/${collectionId}/items${liveOnly ? "/live" : ""}`;
  const items: { id: string }[] = [];
  let total = 0;

  do {
    const response = await fetch(`${baseUrl}?limit=100&offset=${items.length}`, {
      headers: { 'Authorization': `Bearer ${token}`, 'accept': 'application/json' }
    });
    const data = await response.json();
    if (!response.ok) {
      return new Response(JSON.stringify(data), { headers: corsHeaders, status: response.status });
    }

    const page = Array.isArray(data.items) ? data.items : [];
    items.push(...page);
    total = data.pagination?.total ?? items.length;
    if (page.length === 0) break;
  } while (items.length < total);

  if (liveOnly) {
    return new Response(
      JSON.stringify({ liveItemIds: items.map((item) => item.id) }),
      { headers: corsHeaders, status: 200 }
    );
  }

  return new Response(
    JSON.stringify({ items, pagination: { limit: items.length, offset: 0, total } }),
    { headers: corsHeaders, status: 200 }
  );
}

// 1b. Standalone Function to Handle Fetching a Collection's field definitions (GET ?schema=1)
async function handleGetSchema(collectionId: string, token: string) {
  const response = await fetch(`https://api.webflow.com/v2/collections/${collectionId}`, {
    headers: { 'Authorization': `Bearer ${token}`, 'accept': 'application/json' }
  });

  const data = await response.json();
  return new Response(JSON.stringify(data), { headers: corsHeaders, status: response.status });
}

// 2. Standalone Function to Handle Item Deletion (DELETE)
async function handleDeleteItem(collectionId: string, itemId: string, token: string) {
  const deleteUrl = `https://api.webflow.com/v2/collections/${collectionId}/items/${itemId}`;

  // Deleting the CMS item alone leaves the published page live, so unpublish it first.
  // 404 just means the item was never published.
  const unpublishResponse = await fetch(`${deleteUrl}/live`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  if (!unpublishResponse.ok && unpublishResponse.status !== 404) {
    const errData = await unpublishResponse.text();
    return new Response(JSON.stringify({ error: `Failed to unpublish item: ${errData}` }), { headers: corsHeaders, status: unpublishResponse.status });
  }

  const response = await fetch(deleteUrl, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  
  if (!response.ok) {
    const errData = await response.text();
    return new Response(JSON.stringify({ error: errData }), { headers: corsHeaders, status: response.status });
  }
  
  return new Response(JSON.stringify({ success: true, id: itemId }), { 
    headers: corsHeaders, 
    status: 200 
  });
}

// 3. Standalone Function to Handle Item Creation (POST)
async function handleCreateItem(collectionId: string, body: any, token: string) {
  const baseUrl = `https://api.webflow.com/v2/collections/${collectionId}/items`;
  
  const response = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'accept': 'application/json',
      'content-type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  
  const data = await response.json();
  return new Response(JSON.stringify(data), { headers: corsHeaders, status: response.status });
}

// 4. Standalone Function to Handle Item Update (PATCH)
async function handleUpdateItem(collectionId: string, itemId: string, body: any, token: string) {
  const updateUrl = `https://api.webflow.com/v2/collections/${collectionId}/items/${itemId}`;

  // Only forward Webflow item properties, not our routing keys (action, itemId, collectionId)
  const updateBody: Record<string, unknown> = { fieldData: body.fieldData || {} };
  if (body.isArchived !== undefined) updateBody.isArchived = body.isArchived;
  if (body.isDraft !== undefined) updateBody.isDraft = body.isDraft;

  const response = await fetch(updateUrl, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'accept': 'application/json',
      'content-type': 'application/json'
    },
    body: JSON.stringify(updateBody)
  });

  const data = await response.json();
  return new Response(JSON.stringify(data), { headers: corsHeaders, status: response.status });
}

// 5. Standalone Function to Publish Items to the live site (create/update only change the staged item)
async function handlePublishItems(collectionId: string, itemIds: string[], token: string) {
  const publishUrl = `https://api.webflow.com/v2/collections/${collectionId}/items/publish`;

  const response = await fetch(publishUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'accept': 'application/json',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ itemIds })
  });

  const data = await response.json().catch(() => ({}));
  return new Response(JSON.stringify(data), { headers: corsHeaders, status: response.status });
}

// 6. Standalone Function to Unpublish an Item: off the live site, but kept in the CMS as a draft
async function handleUnpublishItem(collectionId: string, itemId: string, token: string) {
  const liveUrl = `https://api.webflow.com/v2/collections/${collectionId}/items/${itemId}/live`;

  const response = await fetch(liveUrl, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${token}` }
  });

  // Not live: still mark it as a draft, so the next full site publish doesn't put it live
  if (response.status === 404) {
    return await handleUpdateItem(collectionId, itemId, { isDraft: true }, token);
  }

  if (!response.ok) {
    const errData = await response.text();
    return new Response(JSON.stringify({ error: `Failed to unpublish item: ${errData}` }), { headers: corsHeaders, status: response.status });
  }

  return new Response(JSON.stringify({ success: true, id: itemId }), { headers: corsHeaders, status: 200 });
}

// --- Main Router Server Handler ---
serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const token = Deno.env.get("WEBFLOW_API_TOKEN");
    if (!token) throw new Error("Missing WEBFLOW_API_TOKEN environment variable");

    const requestUrl = new URL(req.url);
    const targetCollectionUrl = requestUrl.searchParams.get("collection");
    
    // Fallback default collection ID if nothing else is specified
    const defaultCollectionId = "6a19c17541e0a2e267e7184f";

    // Route GET requests
    if (req.method === 'GET') {
      const collectionId = targetCollectionUrl || defaultCollectionId;
      if (requestUrl.searchParams.get("schema")) {
        return await handleGetSchema(collectionId, token);
      }
      return await handleGetItems(collectionId, token, !!requestUrl.searchParams.get("live"));
    }

    // Route POST requests
    if (req.method === 'POST') {
      const body = await req.json();
      const finalCollectionId = body.collectionId || targetCollectionUrl || defaultCollectionId;

      // Detect if the payload intent is a deletion activity
      if (body.action === "delete" && body.itemId) {
        return await handleDeleteItem(finalCollectionId, body.itemId, token);
      }

      // Detect if the payload intent is an update activity
      if (body.action === "update" && body.itemId) {
        return await handleUpdateItem(finalCollectionId, body.itemId, body, token);
      }

      // Detect if the payload intent is publishing items to the live site
      if (body.action === "publish" && Array.isArray(body.itemIds)) {
        return await handlePublishItems(finalCollectionId, body.itemIds, token);
      }

      // Detect if the payload intent is taking an item off the live site
      if (body.action === "unpublish" && body.itemId) {
        return await handleUnpublishItem(finalCollectionId, body.itemId, token);
      }

      // Never fall through to creation for an unrecognised action
      if (body.action) {
        return new Response(JSON.stringify({ error: `Unknown action "${body.action}"` }), { headers: corsHeaders, status: 400 });
      }

      // Default to normal creation activity
      return await handleCreateItem(finalCollectionId, body, token);
    }

    return new Response(JSON.stringify({ error: "Method not allowed" }), { headers: corsHeaders, status: 405 });

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { headers: corsHeaders, status: 500 });
  }
});