# RTO Work CRM

A full-stack customer and case management application for organizing vehicle finance and RTO compliance work. RTO Work CRM brings customer records, vehicle cases, finance companies, RTO agents, and work progress together in one focused workspace.

## About the Project

I built this project to make it easier to track the operational work associated with a vehicle case—from customer and vehicle details to finance and RTO-related tasks. The application provides a clear case list, structured progress tracking, and role-aware access so teams can manage day-to-day work while administrators can monitor records.

## Key Features

- **Case management:** Create, review, update, search, and manage vehicle cases alongside customer and vehicle information.
- **Work progress tracking:** Track each case through finance NOC, hypothecation cancellation, hypothecation transfer, hypothecation entry, permit and fitness, and dealer ROC tasks.
- **Status and date tracking:** Record task statuses—pending, in progress, done, or not applicable—and associated completion dates.
- **Finance and agent records:** Maintain finance company and RTO agent information and associate them with cases.
- **Search and filtering:** Find cases by customer, vehicle registration, finance company, or agent, and filter by task status.
- **Role-aware workspace:** Staff can manage operational records; administrators have a view-only monitoring role.
- **Account and profile management:** Sign in, create a staff account, and manage profile details.
- **Activity accountability:** Record audit events for case, user, finance company, and agent changes.

## How the Workflow Fits Together

1. Keep customer and vehicle case details in one record.
2. Associate the case with a finance company and/or RTO agent when needed.
3. Update the relevant work items and dates as progress is made.
4. Search or filter the case list to review current work and outstanding tasks.

## Technology

- **Frontend:** React, TypeScript, and Vite
- **Backend:** Node.js, Express, and TypeScript
- **Database:** PostgreSQL
- **Validation and security:** Zod request validation, password hashing with bcrypt, signed session cookies, and Helmet security headers

## Project Structure

- `client/` — React application, pages, and shared UI components
- `server/` — Express API, authentication, and application logic
- `server/db/migrations/` — PostgreSQL schema migrations

## Project Focus

This work demonstrates end-to-end application development across a typed frontend and backend, relational data modeling, authenticated API design, role-based permissions, and a workflow-oriented interface for operational case management.
