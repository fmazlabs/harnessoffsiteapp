# harnessoffsiteapp

Minimal, zero-dependency planner to **schedule** meetings and outings, **plan** them (checklist) and **book** spots (attendee list). Overlapping events are flagged. Data is kept in a JSON file (`/data` in the container; emptyDir in k8s, so it is demo-grade storage).

    npm start        # http://localhost:8080
    npm test         # smoke tests

API: `GET/POST /api/events`, `DELETE /api/events/:id`, `POST /api/events/:id/book`, `POST /api/events/:id/plan`, `PATCH /api/events/:id/plan/:pid`, `GET /healthz`.

CI/CD: `.harness/pipeline.yaml` (secret scans, SAST, build, image scan, deploy to Kubernetes).
