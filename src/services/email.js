const nodemailer = require('nodemailer');

function createTransporter() {
  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    },
    tls: {
      rejectUnauthorized: false
    }
  });
}

function generateResultsEmail(attempt, quiz, perQuestion, suggestions) {
  const scoreColor = attempt.scorePercent >= 80 ? '#28a745' : 
                     attempt.scorePercent >= 60 ? '#ffc107' : '#dc3545';
  
  const questionRows = perQuestion.map(q => {
    const status = q.isCorrect ? '✅' : '❌';
    return `<tr><td>${q.questionId}</td><td>${status}</td><td>${q.score}</td><td>${q.feedback || '-'}</td></tr>`;
  }).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head><title>Quiz Results</title></head>
    <body style="font-family: Arial, sans-serif;">
      <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1>🎯 Quiz Results</h1>
        <p><strong>Subject:</strong> ${quiz.subject}</p>
        <p><strong>Grade:</strong> ${quiz.grade}</p>
        <p><strong>Score:</strong> <span style="color: ${scoreColor}; font-size: 1.5em;">${attempt.scorePercent}%</span></p>
        
        <h3>Question Results:</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <tr style="background: #f2f2f2;"><th>Question</th><th>Status</th><th>Score</th><th>Feedback</th></tr>
          ${questionRows}
        </table>
        
        ${suggestions && suggestions.length > 0 ? `
          <h3>💡 Study Suggestions:</h3>
          <ul>${suggestions.map(s => `<li>${s}</li>`).join('')}</ul>
        ` : ''}
        
        <p>Keep practicing to improve your scores! 📚</p>
      </div>
    </body>
    </html>
  `;
}

async function sendQuizResults(userEmail, attempt, quiz, perQuestion, suggestions) {
  try {
    const transporter = createTransporter();
    
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: userEmail,
      subject: `Quiz Results - ${quiz.subject} (Grade ${quiz.grade}) - ${attempt.scorePercent}%`,
      html: generateResultsEmail(attempt, quiz, perQuestion, suggestions),
      text: `
Quiz Results
Subject: ${quiz.subject}
Grade: ${quiz.grade}
Score: ${attempt.scorePercent}%

Question Results:
${perQuestion.map(q => `${q.isCorrect ? '✅' : '❌'} ${q.questionId}: ${q.score} points`).join('\n')}

${suggestions && suggestions.length > 0 ? `Suggestions:\n${suggestions.map(s => `- ${s}`).join('\n')}` : ''}
      `.trim()
    };

    const result = await transporter.sendMail(mailOptions);
    console.log('Email sent:', result.messageId);
    return { success: true, messageId: result.messageId };
    
  } catch (error) {
    console.error('Email failed:', error);
    return { success: false, error: error.message };
  }
}

module.exports = { sendQuizResults };
