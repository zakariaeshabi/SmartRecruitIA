package com.smartrecruit.repository;

import com.smartrecruit.model.OtpChallenge;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;

public interface OtpChallengeRepository
  extends JpaRepository<OtpChallenge, Long>
{
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  Optional<OtpChallenge> findByEmailAndPurpose(String email, String purpose);
}
