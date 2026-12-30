package com.jassi.ai.sync

import com.jassi.ai.model.NoteItem
import org.json.JSONArray
import org.json.JSONObject

data class AndroidSyncConflict(
    val noteId: String,
    val title: String,
    val localNote: NoteItem,
    val incomingNote: NoteItem
)

data class AndroidSyncReconcileResult(
    val mergedNotes: List<NoteItem>,
    val conflicts: List<AndroidSyncConflict>
)

object SyncConflictManager {

    fun exportNotesSnapshotJson(notes: List<NoteItem>, deviceLabel: String = "Android Phone"): String {
        val arr = JSONArray()
        notes.forEach { n ->
            arr.put(
                JSONObject().apply {
                    put("id", n.id)
                    put("title", n.title)
                    put("content", n.content)
                    put("updatedAt", n.updatedAt)
                    put("category", n.category)
                    put("pinned", n.pinned)
                }
            )
        }
        return JSONObject().apply {
            put("version", 1)
            put("deviceLabel", deviceLabel)
            put("exportedAtMillis", System.currentTimeMillis())
            put("notes", arr)
        }.toString(2)
    }

    fun reconcileIncomingNotesJson(
        localNotes: List<NoteItem>,
        incomingJson: String
    ): AndroidSyncReconcileResult {
        val root = JSONObject(incomingJson)
        val arr = root.optJSONArray("notes") ?: JSONArray()
        val incomingNotes = buildList {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                add(
                    NoteItem(
                        id = obj.optString("id"),
                        title = obj.optString("title"),
                        content = obj.optString("content"),
                        updatedAt = obj.optString("updatedAt"),
                        category = obj.optString("category", "General"),
                        pinned = obj.optBoolean("pinned", false)
                    )
                )
            }
        }

        val localMap = localNotes.associateBy { it.id }
        val mergedMap = localMap.toMutableMap()
        val conflicts = mutableListOf<AndroidSyncConflict>()

        for (inc in incomingNotes) {
            val loc = localMap[inc.id]
            if (loc == null) {
                mergedMap[inc.id] = inc
            } else if (loc.title != inc.title || loc.content != inc.content || loc.category != inc.category) {
                conflicts.add(
                    AndroidSyncConflict(
                        noteId = inc.id,
                        title = loc.title,
                        localNote = loc,
                        incomingNote = inc
                    )
                )
            }
        }

        return AndroidSyncReconcileResult(
            mergedNotes = mergedMap.values.toList(),
            conflicts = conflicts
        )
    }
}
