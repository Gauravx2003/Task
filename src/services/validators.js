const { z } = require('zod');

const OptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1)
});

const MCQAnswerKeySchema = z.object({
  correctOptionId: z.string().min(1)
});

const ShortAnswerKeySchema = z.object({
  rubric: z.string().min(1).optional(),
  keywords: z.array(z.string().min(1)).min(1)
});

const QuestionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['mcq', 'short']),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  text: z.string().min(1),
  options: z.array(OptionSchema).optional(),
  answerKey: z.union([MCQAnswerKeySchema, ShortAnswerKeySchema]).optional()
});

const QuestionArraySchema = z.array(QuestionSchema).min(1);

module.exports = {
  OptionSchema,
  MCQAnswerKeySchema,
  ShortAnswerKeySchema,
  QuestionSchema,
  QuestionArraySchema
};
