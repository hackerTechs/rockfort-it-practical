import { Router } from 'express';
import { authRouter } from './modules/auth/auth.routes';
import { userRouter } from './modules/users/user.routes';
import { projectRouter } from './modules/projects/project.routes';
import { taskRouter } from './modules/tasks/task.routes';
import { materialRouter } from './modules/materials/material.routes';
import { approvalRouter } from './modules/approvals/approval.routes';
import { contractorRouter } from './modules/contractors/contractor.routes';
import { expenseRouter } from './modules/expenses/expense.routes';
import { documentRouter } from './modules/documents/document.routes';
import { notificationRouter } from './modules/notifications/notification.routes';
import { activityRouter } from './modules/activity/activity.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';

/**
 * Central API router. Feature routers are mounted here so the app wiring stays in
 * one place.
 */
export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/projects', projectRouter);
apiRouter.use('/tasks', taskRouter);
apiRouter.use('/materials', materialRouter);
apiRouter.use('/approvals', approvalRouter);
apiRouter.use('/contractors', contractorRouter);
apiRouter.use('/expenses', expenseRouter);
apiRouter.use('/documents', documentRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/activity', activityRouter);
apiRouter.use('/dashboard', dashboardRouter);
