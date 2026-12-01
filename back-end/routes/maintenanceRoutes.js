const express = require("express");
const router = express.Router();
const pool = require("../db");

const allowedActivityTypes = ["Cleaning", "Repair", "Inspection"];

// GET all maintenance activities
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        m.activity_id AS "activityId",
        m.asset_id AS "assetId",
        a.location,
        m.activity_type AS "activityType",
        m.description,
        m.activity_date AS "activityDate",
        m.created_at AS "createdAt",
        m.verification_status AS "verificationStatus"

      FROM maintenance_activities m
      INNER JOIN assets a
        ON m.asset_id = a.asset_id
      ORDER BY m.activity_date DESC, m.activity_id DESC
    `);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Error fetching maintenance activities:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch maintenance activities",
    });
  }
});

// POST create maintenance activity
router.post("/", async (req, res) => {
  const { assetId, activityType, description, activityDate } = req.body;

  if (
    typeof assetId !== "string" ||
    !assetId.trim() ||
    typeof description !== "string" ||
    !description.trim()
  ) {
    return res.status(400).json({
      success: false,
      message: "Asset ID and description are required.",
    });
  }

  if (!allowedActivityTypes.includes(activityType)) {
    return res.status(400).json({
      success: false,
      message: "Invalid activity type.",
    });
  }

  if (
    activityDate !== undefined &&
    activityDate !== null &&
    (typeof activityDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(activityDate))
  ) {
    return res.status(400).json({
      success: false,
      message: "Activity date must be in YYYY-MM-DD format.",
    });
  }

  try {
    const result = await pool.query(
      `INSERT INTO maintenance_activities
       (asset_id, activity_type, description, activity_date)
       VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE))
       RETURNING
         activity_id AS "activityId",
         asset_id AS "assetId",
         activity_type AS "activityType",
         description,
         activity_date AS "activityDate",
         created_at AS "createdAt",
         verification_status AS "verificationStatus"`,

      [assetId.trim(), activityType, description.trim(), activityDate || null],
    );

    res.status(201).json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error creating maintenance activity:", error);

    if (error.code === "23503") {
      return res.status(400).json({
        success: false,
        message: "Asset not found.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Failed to create maintenance activity",
    });
  }
});

// PATCH update maintenance activity verification status
router.patch("/:activityId/verification", async (req, res) => {
  const { activityId } = req.params;
  const { verificationStatus } = req.body;

  const allowedStatuses = ["Pending", "Verified", "Rejected"];

  // Validate activity ID
  if (!/^\d+$/.test(activityId) || Number(activityId) <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid activity ID.",
    });
  }

  // Validate verification status
  if (!allowedStatuses.includes(verificationStatus)) {
    return res.status(400).json({
      success: false,
      message: "Invalid verification status.",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE maintenance_activities
       SET verification_status = $1
       WHERE activity_id = $2
       RETURNING
         activity_id AS "activityId",
         verification_status AS "verificationStatus"`,
      [verificationStatus, Number(activityId)],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Maintenance activity not found.",
      });
    }

    res.json({
      success: true,
      message: "Verification status updated successfully.",
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Error updating verification status:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update verification status.",
    });
  }
});

//new API
// GET issues reported again after the latest cleaning
router.get("/recurrence", async (req, res) => {
  try {
    const result = await pool.query(`
      WITH latest_cleaning AS (
        SELECT DISTINCT ON (asset_id)
          asset_id,
          activity_date AS last_cleaning_date
        FROM maintenance_activities
        WHERE activity_type = 'Cleaning'
        AND verification_status = 'Verified'
        ORDER BY asset_id, activity_date DESC, activity_id DESC
      ),

      issue_recurrence AS (
        SELECT
          r.asset_id AS "assetId",
          a.location,
          MIN(r.issue) AS issue,
          lc.last_cleaning_date AS "lastCleaningDate",

          COUNT(*) FILTER (
            WHERE (r.created_at AT TIME ZONE 'Asia/Kolkata')::date
                  < lc.last_cleaning_date
          )::int AS "reportsBeforeCleaning",

          COUNT(*) FILTER (
            WHERE (r.created_at AT TIME ZONE 'Asia/Kolkata')::date
                  > lc.last_cleaning_date
          )::int AS "reportsAfterCleaning",

          MAX(r.created_at) FILTER (
            WHERE (r.created_at AT TIME ZONE 'Asia/Kolkata')::date
                  > lc.last_cleaning_date
          ) AS "lastReportedAfterCleaning"

        FROM reports r

        INNER JOIN latest_cleaning lc
          ON r.asset_id = lc.asset_id

        INNER JOIN assets a
          ON r.asset_id = a.asset_id

        GROUP BY
          r.asset_id,
          a.location,
          LOWER(TRIM(r.issue)),
          lc.last_cleaning_date
      )

      SELECT
        "assetId",
        location,
        issue,
        "lastCleaningDate",
        "reportsBeforeCleaning",
        "reportsAfterCleaning",
        "lastReportedAfterCleaning",
            (
      ("lastReportedAfterCleaning" AT TIME ZONE 'Asia/Kolkata')::date
      - "lastCleaningDate"
    ) AS "daysToRecurrence",
        'Repeated after cleaning' AS "recurrenceStatus"

      FROM issue_recurrence

      WHERE "reportsBeforeCleaning" > 0
        AND "reportsAfterCleaning" > 0

      ORDER BY "lastReportedAfterCleaning" DESC
    `);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Error detecting maintenance recurrence:", error);

    res.status(500).json({
      success: false,
      message: "Failed to detect maintenance recurrence",
    });
  }
});

// GET historical maintenance recurrence
// //verified_cleanings: selects only confirmed cleaning activities.
// PARTITION BY asset_id: calculates the sequence separately for each drain.
// ORDER BY activity_date, activity_id: arranges cleaning events chronologically.
// LEAD(activity_date): retrieves the next cleaning date.

router.get("/recurrence/history", async (req, res) => {
  try {
    const result = await pool.query(`
      WITH verified_cleanings AS (
        SELECT
          activity_id,
          asset_id,
          activity_date,
          LEAD(activity_date) OVER (
            PARTITION BY asset_id
            ORDER BY activity_date, activity_id
          ) AS next_cleaning_date
        FROM maintenance_activities
        WHERE activity_type = 'Cleaning'
          AND verification_status = 'Verified'
      )

          ,
issue_recurrence AS (
  SELECT
    vc.activity_id,
    vc.asset_id,
    a.location,
    vc.activity_date,
    vc.next_cleaning_date,

    MIN(r.issue) AS issue,

    COUNT(r.asset_id)::int AS reports_after_cleaning,

    MIN(
      (r.created_at AT TIME ZONE 'Asia/Kolkata')::date
    ) AS first_recurrence_date,

    MAX(
      (r.created_at AT TIME ZONE 'Asia/Kolkata')::date
    ) AS last_reported_at

  FROM verified_cleanings vc

  INNER JOIN assets a
    ON a.asset_id = vc.asset_id

  LEFT JOIN reports r
    ON r.asset_id = vc.asset_id

    AND (r.created_at AT TIME ZONE 'Asia/Kolkata')::date
        > vc.activity_date

    AND (
      vc.next_cleaning_date IS NULL
      OR (r.created_at AT TIME ZONE 'Asia/Kolkata')::date
         < vc.next_cleaning_date
    )

  GROUP BY
    vc.activity_id,
    vc.asset_id,
    a.location,
    vc.activity_date,
    vc.next_cleaning_date,
    LOWER(TRIM(r.issue))
)

      SELECT
  *,
  CASE
    WHEN reports_after_cleaning > 0
    THEN first_recurrence_date - activity_date
    ELSE NULL
  END AS days_to_recurrence
FROM issue_recurrence
ORDER BY asset_id, activity_date;
    `);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Error fetching historical cleanings:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch historical cleaning records",
    });
  }
});

module.exports = router;
